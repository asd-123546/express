import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto'

export function database(file) {
  const sql = new DatabaseSync(file)
  const schema=readFileSync(new URL('./schema.sql',import.meta.url),'utf8')
  sql.exec(schema)
  const ddl=sql.prepare("SELECT sql FROM sqlite_master WHERE name='orders'").get().sql
  if(!ddl.includes("'EXPIRED'")){
    sql.exec('PRAGMA foreign_keys=OFF; BEGIN IMMEDIATE')
    try{
      const orders=schema.match(/CREATE TABLE IF NOT EXISTS orders [^;]+;/)[0]
      sql.exec(orders.replace('orders (','orders_new (')+' INSERT INTO orders_new SELECT * FROM orders; DROP TABLE orders; ALTER TABLE orders_new RENAME TO orders;')
      if(sql.prepare('PRAGMA foreign_key_check').get())throw Error('升级前后关联关系不一致')
      sql.exec('COMMIT')
    }catch(e){sql.exec('ROLLBACK');throw e}
    finally{sql.exec('PRAGMA foreign_keys=ON')}
    sql.exec(schema)
  }
  // SQLite 使用单连接，在异步调用之间保持整个请求的事务边界。
  let queue=Promise.resolve()
  function enqueue(fn){
    const result=queue.then(fn)
    queue=result.catch(()=>{})
    return result
  }
  const db = {
    sql,file,dialect:'sqlite',lock:'',
    read:fn=>enqueue(()=>fn(db)),
    close:()=>enqueue(()=>sql.close()),
    one: (query,...args) => sql.prepare(query).get(...args),
    all: (query,...args) => sql.prepare(query).all(...args),
    run: (query,...args) => sql.prepare(query).run(...args),
    // Table and column names come exclusively from server code.
    add(table,fields) {
      const keys = Object.keys(fields)
      return db.run('INSERT INTO '+table+' ('+keys.join()+') VALUES ('+keys.map(()=>'?').join()+')',...Object.values(fields)).lastInsertRowid
    },
    update(table,id,fields) {
      return db.run('UPDATE '+table+' SET '+Object.keys(fields).map(k=>k+'=?').join()+' WHERE id=?',...Object.values(fields),id)
    },
    transaction(fn) {
      return enqueue(async()=>{
        sql.exec('BEGIN IMMEDIATE')
        try {
          const result=await fn(db)
          sql.exec('COMMIT')
          return result
        }catch(e){ sql.exec('ROLLBACK'); throw e }
      })
    },
    page(query,args,q,sort='id DESC') {
      const [pageNum,pageSize]=pagination(q)
      const {total}=db.one('SELECT count(*) total FROM ('+query+')',...args)
      const records=db.all(query+' ORDER BY '+sort+' LIMIT ? OFFSET ?',...args,pageSize,(pageNum-1)*pageSize)
      return {records,total,pageNum,pageSize}
    }
  }
  return db
}
export function check(ok,message='参数不正确',status=400) {
  if(!ok) throw Object.assign(Error(message),{status})
}
export const permit=(ok,msg='无权执行此操作')=>check(ok,msg,403)
export const state=(ok,msg='订单状态已变化，请刷新')=>check(ok,msg,409)
export function found(row,msg='记录不存在或已不可用'){
  check(row,msg,404)
  return row
}
export function str(value,label,max=100,min=1){
  if(value==null)value=''
  check(typeof value==='string',label+'格式有误')
  const s=value.trim()
  check(s.length>=min && s.length<=max && !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(s),label+'需填写 '+min+' 至 '+max+' 个字符')
  return s
}
export function integer(x,min=1,max=2147483647){
  check(['number','string'].includes(typeof x)&&/^\d+$/.test(String(x))&&+x>=min&&+x<=max,'编号或数值超出范围')
  return +x
}
export function pagination(q){return [integer(q.pageNum??1,1,1000000),integer(q.pageSize??15,1,100)]}
export function flag(x){check([true,false,1,0].includes(x),'开关参数不正确');return +x}
export function choice(x,arr){check(arr.includes(x),'请选择有效选项');return x}
export function phone(x){check(typeof x==='string'&&/^1[3-9]\d{9}$/.test(x),'请填写正确的 11 位手机号');return x}
export function contact(x){check(typeof x==='string'&&/^[\p{L} ·.]{1,30}$/u.test(x.trim()),'请输入正确的联系人姓名');return x.trim()}
export function money(x){
  if(x==null||x==='')return null
  check(['string','number'].includes(typeof x)&&/^\d{1,7}(\.\d{1,2})?$/.test(x),'金额须为非负数，最多两位小数')
  return Math.round(Number(x)*100)
}
export function timestamp(x){
  if(!x)return null
  check(Number.isSafeInteger(x)&&x>0&&x<4102444800000,'时间格式不正确')
  return x
}
export const day=t=>new Date(t+28800000).toISOString().slice(0,10)
export function range(q){
  const parse=x=>{
    const t=Date.parse(x+'T00:00:00+08:00')
    check(/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(t)&&day(t)===x,'日期格式不正确')
    return t
  }
  const from=q.from?parse(q.from):0, to=q.to?parse(q.to)+86400000:4102444800000
  check(from<to,'结束日期不能早于开始日期')
  return [from,to]
}
export const random=()=>randomBytes(32).toString('hex')
export const digest=s=>createHash('sha256').update(s).digest('hex')
export const number=prefix=>prefix+Date.now().toString(36).toUpperCase()+randomBytes(4).toString('hex').toUpperCase()
export function hash(p,salt=random()){return salt+':'+scryptSync(p,salt,64).toString('hex')}
export function matches(p,s){return timingSafeEqual(Buffer.from(hash(p,s.split(':')[0])),Buffer.from(s))}
export async function audit({db,uid,now},action,subject,target,detail=''){
  await db.add('audit',{adminId:uid,action,subject,target,detail:String(detail).replace(/1[3-9]\d{9}/g,'[手机号已隐藏]'),created:now})
}
export async function notify({db,now},userId,type,title,content,refs){
  return await db.add('notifications',{userId,type,title,content,...refs,created:now})
}
export const sceneList=['EXPRESS','PURCHASE','DELIVERY']
export const complaintTypes=['MISSING','DAMAGE','DELAY','DISPUTE','FALSE','OTHER']
export const liveNotice="status='PUBLISHED' AND publishAt<=? AND (expireAt IS NULL OR expireAt>?)"
export async function distribute(db,now){
  for(const a of await db.all('SELECT id,title FROM announcements WHERE notified=0 AND '+liveNotice+db.lock,now,now)){
    await db.run(`INSERT ${db.dialect==='mysql'?'IGNORE':'OR IGNORE'} INTO notifications(userId,announcementId,type,title,content,created)
      SELECT id,?,'ANNOUNCEMENT','校园公告',?,? FROM users WHERE enabled=1`,a.id,a.title,now)
    await db.update('announcements',a.id,{notified:1})
  }
}
