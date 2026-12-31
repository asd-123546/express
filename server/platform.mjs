import {check,permit,found,state,str,integer,phone,contact,choice,audit,notify,matches,hash,range} from './core.mjs'
import {appeal,resolveAppeal,penalty,identity,settings,configure} from './policy.mjs'
import {snapshot,imageBytes} from './storage.mjs'
import {ownedImage} from './orders.mjs'

async function apply(c){
  const {db,b,uid,now}=c
  state(['NONE','REJECTED'].includes((await identity(db,uid)).verification),'申请已提交或已通过')
  const image=await ownedImage(c,b.image)
  permit(!await db.one(`SELECT id FROM attachments WHERE image=? UNION SELECT id FROM messages WHERE image=?
    UNION SELECT id FROM complaints WHERE image=? UNION SELECT id FROM users WHERE avatar=?`,image,image,image,image),'请单独上传认证材料')
  const student=str(b.student,'学号',32,3).toUpperCase()
  check(/^[A-Z0-9-]+$/.test(student),'请核对学号')
  await db.add('applications',{userId:uid,realName:contact(b.realName),student,college:str(b.college,'院系',60),
    phone:phone(b.phone),image,status:'PENDING',created:now})
  await notify(c,uid,'VERIFY','认证已提交','审核通过后可接单')
}
async function review(c){
  const {db,id,uid,b,now}=c
  const a=found(await db.one('SELECT * FROM applications WHERE id=?'+db.lock,id))
  state(a.status==='PENDING','此申请已处理')
  const status=choice(b.status,['APPROVED','REJECTED'])
  const reason=str(b.reason,'审核说明',300)
  if(status==='APPROVED')state(!await db.one("SELECT id FROM applications WHERE student=? AND status='APPROVED'",a.student),'学号已认证，请核实')
  await db.update('applications',id,{status,reason,adminId:uid,handled:now})
  await audit(c,'跑腿员审核','applications',id,'PENDING → '+status+' '+reason)
  await notify(c,a.userId,'VERIFY',status==='APPROVED'?'跑腿员认证通过':'认证未通过，可重新申请',reason)
}
async function evidence(c){
  const row=found(await c.db.one('SELECT * FROM applications WHERE id=?',c.id))
  const photo=found(await c.db.one('SELECT * FROM images WHERE id=?',row.image),'预置账号没有材料')
  await audit(c,'核验认证材料','applications',c.id)
  return {...row,url:'data:'+photo.mime+';base64,'+(await imageBytes(c.db,photo)).toString('base64')}
}
async function preference(c){
  const {db,b,uid}=c
  const categoryId=b.categoryId?integer(b.categoryId):null
  if(categoryId)found(await db.one('SELECT id FROM categories WHERE id=? AND enabled=1',categoryId))
  const args=[uid,categoryId,str(b.campus,'偏好校区',40,0),str(b.area,'偏好区域',40,0)]
  if(db.dialect==='mysql')await db.run('INSERT INTO preferences(id,categoryId,campus,area) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE categoryId=?,campus=?,area=?',...args,...args.slice(1))
  else await db.run('INSERT OR REPLACE INTO preferences(id,categoryId,campus,area) VALUES (?,?,?,?)',...args)
}
async function password(c){
  const row=await c.db.one('SELECT * FROM admins WHERE id=?',c.uid)
  const old=str(c.b.current,'原密码',128),next=str(c.b.next,'新密码',128,10)
  permit(matches(old,row.passwordHash),'原密码不正确')
  check(old!==next,'新密码须与原密码不同')
  await c.db.update('admins',c.uid,{passwordHash:hash(next)})
  await c.db.run("DELETE FROM sessions WHERE role='admin' AND account=?",c.uid)
  await audit(c,'修改密码并注销全部会话','admins',c.uid)
}
const backups=new WeakSet()
export async function makeBackup(c){
  const owner=c.db.owner||c.db
  state(!backups.has(owner),'已有备份正在进行')
  backups.add(owner)
  try{
    const result=c.config.mysql?await (await import('./mysql.mjs')).mysqlBackup(c.db,c.config.mysql,c.config.backupDir):await snapshot(c.db.sql,c.db.file,c.config.backupDir)
    await audit(c,'创建并校验备份','settings',1,result.name)
    return result
  }finally{backups.delete(owner)}
}
async function exportRows(c){
  const {db,b}=c
  const type=choice(b.type,['users','orders','income'])
  const format=k=>db.dialect==='mysql'?'FROM_UNIXTIME('+k+'/1000)':"datetime("+k+"/1000,'unixepoch','+8 hours')"
  const [header,sql]={
    users:[['编号','昵称','手机（脱敏）','校区','区域','启用','注册时间'],`SELECT id,nickname,CASE WHEN phone<>'' THEN substr(phone,1,3)||'****'||substr(phone,-4) ELSE '' END phone,campus,area,enabled,${format('created')} time FROM users`],
    orders:[['订单号','分类','标题','发布者','跑腿员','状态','报酬（元）','发布时间'],`SELECT no,category,title,publisherId,runnerId,status,reward/100.0 amount,${format('created')} time FROM orders`],
    income:[['订单号','跑腿员','分类','金额（元）','状态','完成时间'],`SELECT no,runnerId,category,amount/100.0 amount,status,${format('completed')} time FROM income`]
  }[type]
  const clock=type==='income'?'completed':'created'
  const rows=await db.all(sql+' WHERE '+clock+'>=? AND '+clock+'<? ORDER BY id LIMIT 10001',...range(b))
  check(rows.length<=10000,'请缩小日期范围，单次最多导出一万行')
  await audit(c,'导出报表',type,0,rows.length+' 行')
  return {header,rows:rows.map(r=>Object.values(r))}
}
export function registerPlatform(route){
  route('GET','/runner',async c=>await c.db.one('SELECT * FROM applications WHERE userId=? ORDER BY id DESC LIMIT 1',c.uid)||{status:'NONE'})
  route('POST','/runner',apply)
  route('GET','/preferences',async c=>await c.db.one('SELECT * FROM preferences WHERE id=?',c.uid)||{})
  route('PUT','/preferences',preference)
  route('GET','/credits',async c=>await c.db.page(`SELECT c.*,a.status appeal,a.result FROM credits c LEFT JOIN appeals a ON a.creditId=c.id WHERE c.userId=?`,[c.uid],c.q,'c.id DESC'))
  route('POST','/credits/:id/appeal',appeal)
  const admin=(method,path,handler)=>route(method,'/admin/'+path,handler,'admin')
  admin('GET','applications',async c=>await c.db.page('SELECT id,userId,created,status,handled,reason,image FROM applications'+(c.q.status?' WHERE status=?':''),c.q.status?[c.q.status]:[],c.q))
  admin('POST','applications/:id/view',evidence)
  admin('PUT','applications/:id',review)
  admin('GET','credits',async c=>await c.db.page('SELECT * FROM credits'+(c.q.userId?' WHERE userId=?':''),c.q.userId?[integer(c.q.userId)]:[],c.q))
  admin('GET','appeals',async c=>await c.db.page('SELECT a.*,c.delta,c.orderId,c.reason FROM appeals a JOIN credits c ON a.creditId=c.id',[],c.q,'a.id DESC'))
  admin('PUT','appeals/:id',resolveAppeal)
  admin('POST','penalties/:id',penalty)
  admin('GET','alerts',async c=>await c.db.page(`SELECT a.*,o.title,o.status,o.round currentRound,EXISTS(SELECT 1 FROM credits WHERE ref=${c.db.dialect==='mysql'?"CONCAT('late:',a.orderId,':',a.round)":"'late:'||a.orderId||':'||a.round"}) scored FROM alerts a JOIN orders o ON a.orderId=o.id`+
    (c.q.active==='1'?' WHERE a.stage=o.status AND a.round=o.round':''),[],c.q,'a.id DESC'))
  admin('GET','evaluations',async c=>await c.db.page('SELECT * FROM evaluations',[],c.q))
  admin('GET','settings',async c=>await settings(c.db))
  admin('PUT','settings',configure)
  admin('GET','experiment',async c=>await c.db.all(`SELECT source,count(*) views,count(accepted) accepts,round(avg(score),2) score,
    round(100.0*count(accepted)/count(*),2) rate FROM impressions WHERE created>=? AND created<? GROUP BY source`,...range(c.q)))
  admin('POST','password',password)
  admin('POST','backup',makeBackup)
  admin('POST','export',exportRows)
}
