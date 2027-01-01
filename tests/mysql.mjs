// 创建一次性的本机 MySQL 实例。只使用临时数据库、随机账号及随机端口，不读取业务连接配置。
import {mkdtempDisposableSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {createServer} from 'node:net'
import {setTimeout as delay} from 'node:timers/promises'
import {random} from './fixture.mjs'
import mysql from 'mysql2/promise'
import assert from 'node:assert/strict'

// Windows 的 mysqld 命令行在部分区域设置中会截断中文数据目录。
const base=process.platform==='win32'&&/[^\x00-\x7F]/.test(tmpdir())?join(process.env.SystemRoot,'Temp'):tmpdir()
const tmp=mkdtempDisposableSync(join(base,'qinghe-mysql-'))
const lab=tmp.path
const bin=process.env.MYSQLD_PATH||'mysqld'
const reserve=createServer().listen(0,'127.0.0.1')
await once(reserve,'listening')
const port=reserve.address().port
await new Promise(done=>reserve.close(done))
const opts={host:'127.0.0.1',port,user:'qinghe_test',password:random(),database:'qinghe_test'}
const data=join(lab,'data'),init=join(lab,'init.sql'),log=join(lab,'mysql.log')
const args=['--no-defaults','--datadir='+data,'--tmpdir='+lab,'--log-error='+log,'--innodb-buffer-pool-size=32M','--skip-log-bin','--secure-file-priv=NULL']
let child,exited,conn
try{
  writeFileSync(init,[
    'CREATE DATABASE qinghe_test CHARACTER SET utf8mb4;',
    "CREATE USER 'qinghe_test'@'127.0.0.1' IDENTIFIED BY '"+opts.password+"';",
    "GRANT ALL ON qinghe_test.* TO 'qinghe_test'@'127.0.0.1';",
    "GRANT ALL ON qinghe_demo.* TO 'qinghe_test'@'127.0.0.1';",
    "GRANT ALL ON qinghe_regression.* TO 'qinghe_test'@'127.0.0.1';",
    "GRANT ALL ON qinghe_flows.* TO 'qinghe_test'@'127.0.0.1';",
    "GRANT ALL ON qinghe_release.* TO 'qinghe_test'@'127.0.0.1';",
    "GRANT ALL ON qinghe_restore.* TO 'qinghe_test'@'127.0.0.1';",
    "GRANT SHUTDOWN ON *.* TO 'qinghe_test'@'127.0.0.1';"
  ].join('\n')+'\n',{mode:0o600})
  execFileSync(bin,[...args,'--initialize'],{timeout:90000,windowsHide:true,stdio:'ignore'})
  opts.serverPublicKey=readFileSync(join(data,'public_key.pem'),'utf8')
  child=spawn(bin,[...args,'--bind-address=127.0.0.1','--port='+port,'--mysqlx=OFF','--skip-name-resolve','--init-file='+init,'--console'],
    {windowsHide:true,stdio:['ignore','ignore','pipe']})
  child.stderr.on('data',d=>{
    for(const line of d.toString().split('\n'))if(line.includes('[ERROR]')&&!/password|IDENTIFIED|qinghe_test'@|init.sql:/i.test(line))console.log(line.slice(0,230))
  })
  exited=once(child,'exit')
  for(let i=0;i<120&&child.exitCode==null;i++){
    try{conn=await mysql.createConnection({...opts,multipleStatements:true});break}
    catch(e){if(!['ECONNREFUSED','ETIMEDOUT','ECONNRESET'].includes(e.code))throw e}
    await delay(250)
  }
  assert(conn,'临时 MySQL 未启动')
  const schema=readFileSync(new URL('../database/mysql/01-schema.sql',import.meta.url),'utf8')
  await conn.query(schema)
  await conn.query(schema)
  const [[info]]=await conn.query("SELECT version() v,(SELECT count(*) FROM information_schema.tables WHERE table_schema=database()) n,(SELECT count(*) FROM information_schema.referential_constraints WHERE constraint_schema=database()) fks")
  console.log('MySQL',info.v,'tables',info.n,'foreign keys',info.fks)
  assert.equal(info.n,27)
  assert.equal(info.fks,49)
  await conn.query(readFileSync(new URL('../database/mysql/03-check.sql',import.meta.url),'utf8'))
  const backup=process.argv.find(a=>a.startsWith('--verify-backup='))
  if(backup){
    const sql=readFileSync(backup.slice('--verify-backup='.length),'utf8')
    assert(sql.trim().endsWith('COMMIT;'))
    await conn.query(sql)
    const [orders]=await conn.query(readFileSync(new URL('../database/mysql/02-order-check.sql',import.meta.url),'utf8'))
    assert.equal(orders.filter(o=>o.issue).length,0)
    const [[counts]]=await conn.query("SELECT (SELECT COUNT(*) FROM users) users_total,(SELECT COUNT(*) FROM income WHERE status='VALID') bills,(SELECT COUNT(*) FROM attachments) proofs,(SELECT COUNT(*) FROM evaluations) ratings,(SELECT COUNT(*) FROM sessions) sessions")
    assert.equal(counts.sessions,0)
    console.log('RESTORE_OK',orders.length,'orders',counts)
  }else if(!process.argv.includes('--ddl-only')){
    const {javaChecks}=await import('./java.mjs')
    await javaChecks({opts,conn,schema,lab})
  }
}catch(e){
  console.error('MySQL 测试失败',e.code||e.name,e.sqlMessage?'数据库操作失败':e.message.slice(0,240))
  if(!conn){
    try{console.error(readFileSync(log,'utf8').split('\n').filter(x=>x&&!/password|IDENTIFIED|qinghe_test'@|init.sql:/i.test(x)).slice(-12).join('\n'))}catch{}
  }
  if(!e.sqlMessage&&e.stack)console.error(e.stack.split('\n').filter(x=>x.trim().startsWith('at ')).slice(0,5).join('\n'))
  process.exitCode=1
}finally{
  if(conn){try{await conn.query('SHUTDOWN')}catch{}finally{await conn.end().catch(()=>{})}}
  if(child&&child.exitCode==null){
    const wait=setTimeout(()=>{
      if(process.platform==='win32'&&child.pid&&child.exitCode===null){
        try{execFileSync('taskkill.exe',['/PID',String(child.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'})}catch{}
      }else child.kill()
    },12000)
    await exited
    clearTimeout(wait)
  }
  for(let i=0;i<8;i++){
    try{tmp.remove();break}
    catch(error){if(i===7)throw error;await delay(600)}
  }
}
