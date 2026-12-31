import mysql from 'mysql2/promise'
import {open} from 'node:fs/promises'
import {mkdirSync,unlinkSync,existsSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pagination,random,check} from './core.mjs'

export function mysqlOptions(demo){
  const env=process.env
  const database=demo?env.MYSQL_DEMO_DATABASE||'qinghe_demo':env.MYSQL_DATABASE||'qinghe_campus'
  const port=Number(env.MYSQL_PORT||3306)
  check(/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(database),'请检查 MySQL 数据库名称')
  check((env.MYSQL_DEMO_DATABASE||'qinghe_demo').toLowerCase()!==(env.MYSQL_DATABASE||'qinghe_campus').toLowerCase(),'正式库与演示库必须分开')
  check(Number.isInteger(port)&&port>=1&&port<=65535,'MySQL 端口不正确')
  check(env.MYSQL_USER&&env.MYSQL_PASSWORD,'请先在 .env.mysql 填写本机 MySQL 连接账号和密码')
  const options={host:env.MYSQL_HOST||'127.0.0.1',port,database,user:env.MYSQL_USER,password:env.MYSQL_PASSWORD}
  if(env.MYSQL_SERVER_PUBLIC_KEY)options.serverPublicKey=readFileSync(env.MYSQL_SERVER_PUBLIC_KEY,'utf8')
  if(env.MYSQL_SSL_CA)options.ssl={ca:readFileSync(env.MYSQL_SSL_CA,'utf8'),rejectUnauthorized:true,verifyIdentity:true}
  return options
}

// 表和字段只来自后端常量。所有用户数据均使用预处理语句的参数传递。
function identifier(name){
  if(!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name))throw Error('非法数据库标识符')
  return '`'+name+'`'
}
function session(connection,write,owner){
  const tx={
    dialect:'mysql',lock:write?' FOR UPDATE':'',owner,
    async beginSnapshot(){
      await connection.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ')
      await connection.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY')
    },
    commit:()=>connection.commit(),
    rollback:()=>connection.rollback().catch(()=>connection.destroy()),
    async all(sql,...args){
      const [rows]=await connection.execute(sql,args)
      return rows
    },
    async one(sql,...args){return (await tx.all(sql,...args))[0]},
    async run(sql,...args){
      const [result]=await connection.execute(sql,args)
      return {changes:result.affectedRows,lastInsertRowid:result.insertId}
    },
    async add(table,data){
      const cols=Object.keys(data)
      const sql='INSERT INTO '+identifier(table)+' ('+cols.map(identifier).join()+') VALUES ('+cols.map(()=>'?').join()+')'
      return (await tx.run(sql,...Object.values(data))).lastInsertRowid
    },
    update(table,id,data){
      const fields=Object.keys(data).map(k=>identifier(k)+'=?').join()
      return tx.run('UPDATE '+identifier(table)+' SET '+fields+' WHERE id=?',...Object.values(data),id)
    },
    async page(query,args,q,sort='id DESC'){
      const [pageNum,pageSize]=pagination(q)
      const {total}=await tx.one('SELECT count(*) total FROM ('+query+') AS page_source',...args)
      // LIMIT 仅拼接 pagination 校验过的整数，排序列由服务端枚举给出。
      const records=await tx.all(query+' ORDER BY '+sort+' LIMIT '+pageSize+' OFFSET '+((pageNum-1)*pageSize),...args)
      return {records,total,pageNum,pageSize}
    }
  }
  return tx
}
export async function mysqlDatabase(options){
  const pool=mysql.createPool({...options,connectionLimit:8,queueLimit:100,charset:'utf8mb4',decimalNumbers:true,
    jsonStrings:true,dateStrings:true,timezone:'+08:00',multipleStatements:false})
  // 一个请求的事务固定在同一连接上。写请求由业务代码锁定订单或用户行。
  async function use(fn,write){
    for(let n=0;;n++){
      const connection=await pool.getConnection()
      try{
        await connection.query("SET SESSION time_zone='+08:00'")
        if(write){
          await connection.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED')
          await connection.beginTransaction()
        }
        const result=await fn(session(connection,write,pool))
        if(write)await connection.commit()
        return result
      }catch(err){
        if(write)await connection.rollback().catch(()=>connection.destroy())
        if(write&&err.code==='ER_LOCK_DEADLOCK'&&n<2)continue
        if(err.code==='ER_DUP_ENTRY')throw Object.assign(Error('数据已存在或状态已变更，请刷新后重试'),{status:409})
        throw err
      }finally{connection.release()}
    }
  }
  const db={dialect:'mysql',transaction:fn=>use(fn,true),read:fn=>use(fn,false),close:()=>pool.end()}
  try{
    const row=await db.read(tx=>tx.one("SELECT count(*) n FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name IN ('orders','users','events','admins','income','image_files','message_rounds')"))
    check(row.n===7,'缺少业务表，请在 Navicat 中先执行 database/mysql/01-schema.sql')
    return db
  }catch(e){await db.close();throw e}
}

// 只备份本应用的业务表。字符串和字节使用十六进制，避免 SQL 模式、换行和引号改变数据。
function literal(value){
  if(value===null)return 'NULL'
  if(typeof value==='number'){
    if(!Number.isFinite(value))throw Error('无效数字')
    return String(value)
  }
  if(Buffer.isBuffer(value))return "X'"+value.toString('hex')+"'"
  if(typeof value!=='string')throw Error('无法导出此字段')
  return "CONVERT(X'"+Buffer.from(value,'utf8').toString('hex')+"' USING utf8mb4)"
}
export async function mysqlBackup(tx,options,folder='backups'){
  mkdirSync(folder,{recursive:true})
  const name=options.database+'-'+Date.now()+'-'+random().slice(0,6)+'.sql'
  const target=resolve(folder,name)
  const schema=readFileSync(new URL('../database/mysql/01-schema.sql',import.meta.url),'utf8')
  const tables=Array.from(schema.matchAll(/CREATE TABLE IF NOT EXISTS .([a-z_]+). \(/g),m=>m[1])
  check(tables.length===27,'备份结构与应用不符')
  const output=await open(target,'wx',0o600)
  const line=s=>output.writeFile(s+'\n')
  try{
    await tx.beginSnapshot()
    await line('-- 仅在新建的空库中恢复。会话不导出，恢复后须重新登录。\n'+schema+'\nSTART TRANSACTION;')
    const avatars=[]
    for(const table of tables){
      if(table==='sessions')continue
      let cursor=0
      for(;;){
        const records=await tx.all('SELECT * FROM '+identifier(table)+' WHERE id>? ORDER BY id LIMIT '+(table==='images'?1:200),cursor)
        if(!records.length)break
        for(const row of records){
          if(table==='users'&&row.avatar!=null){avatars.push([row.id,row.avatar]);row.avatar=null}
          await line('INSERT INTO '+identifier(table)+' ('+Object.keys(row).map(identifier).join()+') VALUES ('+Object.values(row).map(literal).join()+');')
          cursor=row.id
        }
      }
    }
    for(const [id,avatar] of avatars)await line('UPDATE users SET avatar='+literal(avatar)+' WHERE id='+literal(id)+';')
    await line('COMMIT;')
    await output.sync()
    await tx.commit()
    await output.close()
    return {name}
  }catch(error){
    await tx.rollback()
    await output.close().catch(()=>{})
    if(existsSync(target))unlinkSync(target)
    throw error
  }
}
