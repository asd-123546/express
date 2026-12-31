import { check,permit,found,str,integer,flag,phone,contact,day,range,random,digest,matches,liveNotice,audit } from './core.mjs'
import {identity} from './policy.mjs'
import {addImage,imageBytes} from './storage.mjs'
import { ownedImage } from './orders.mjs'

const fields='id,nickname,phone,avatar,campus,area,enabled,created'
const me=async (db,id)=>found(await db.one('SELECT '+fields+' FROM users WHERE id=?',id))
export async function authenticate(db,token,now,required){
  const session=await db.one('SELECT role,account FROM sessions WHERE digest=? AND expires>?',digest(token),now)
  check(session,'登录已失效，请重新登录',401)
  const {role,account:uid}=session
  permit(required===role||required==='both','当前账号无权访问')
  const user=role==='user'?await me(db,uid):await db.one('SELECT id,username,enabled FROM admins WHERE id=?',uid)
  check(user?.enabled,'账号已被禁用',401)
  return {role,uid,user}
}
export async function wechat(code,config){
  str(code,'登录凭证',200)
  check(config.appId&&config.secret,'服务端尚未配置微信登录',503)
  try{
    const args=new URLSearchParams({appid:config.appId,secret:config.secret,js_code:code,grant_type:'authorization_code'})
    const response=await fetch('https://api.weixin.qq.com/sns/jscode2session?'+args,{signal:AbortSignal.timeout(8000)})
    const wx=await response.json()
    check(response.ok&&typeof wx.openid==='string'&&wx.openid&&!wx.errcode,'微信凭证无效，请重试',401)
    return wx.openid
  }catch(e){if(e.status)throw e;check(false,'暂时无法连接微信服务',503)}
}
export async function login(c,role){
  const {db,now,b,config}=c
  let user
  if(role==='admin'){
    const admin=await db.one('SELECT * FROM admins WHERE username=?',str(b.username,'账号',50))
    const ok=matches(str(b.password,'密码',128),admin?.passwordHash||config.dummyHash)
    check(admin?.enabled&&ok,'账号或密码错误，或已停用',401)
    user={id:admin.id,username:admin.username}
  }else{
    const openid=c.openid
    check(openid,'登录凭证无效',401)
    const id=(await db.one('SELECT id FROM users WHERE openid=?',openid))?.id||
      await db.add('users',{openid,nickname:'青禾同学',created:now,updated:now})
    user=await me(db,id)
    check(user.enabled,'账号已被禁用',401)
  }
  const token=random(),expires=now+(role==='admin'?8:168)*3600000
  await db.run('DELETE FROM sessions WHERE expires<=?',now)
  await db.add('sessions',{digest:digest(token),role,account:user.id,expires})
  return {user,token,expires}
}
async function address(c){
  const {db,b,uid,id,now}=c
  const old=id?found(await db.one('SELECT * FROM addresses WHERE id=? AND userId=?',id,uid)):null
  const a={label:str(b.label,'标签',20),contact:contact(b.contact),phone:phone(b.phone),campus:str(b.campus,'校区',40,0),
    area:str(b.area,'区域',40,0),building:str(b.building,'楼栋',80,0),room:str(b.room,'房间号',30,0),
    detail:str(b.detail,'详细地址',150),isDefault:flag(b.isDefault??old?.isDefault??0),updated:Math.max(now,(old?.updated||0)+1)}
  if(a.isDefault)await db.run('UPDATE addresses SET isDefault=0 WHERE userId=?',uid)
  if(old){await db.update('addresses',id,a);return {id}}
  return {id:await db.add('addresses',{...a,userId:uid})}
}
async function upload(c){
  const data=c.b.data
  check(typeof data==='string'&&data.length<=4194304&&/^[A-Za-z0-9+/]+={0,2}$/.test(data),'请上传 3 MB 以内的 JPG 或 PNG 图片')
  const bytes=Buffer.from(data,'base64')
  const jpg=bytes.subarray(0,3).toString('hex')==='ffd8ff'&&bytes.subarray(-2).toString('hex')==='ffd9'
  const png=bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&bytes.subarray(-8).toString('hex')==='49454e44ae426082'
  check(bytes.length>32&&(jpg||png),'仅支持 JPG 和 PNG 图片')
  const mime=jpg?'image/jpeg':'image/png'
  return await addImage(c,mime,bytes)
}
async function readImage(c){
  const {db,id,uid,role,q}=c
  const image=found(await db.one('SELECT * FROM images WHERE id=?',id))
  if(role==='admin'){
    const orderId=integer(q.orderId)
    const reason=str(q.reason,'查阅事由',200)
    permit(await db.one(`SELECT id FROM attachments WHERE image=? AND orderId=? UNION ALL SELECT id FROM messages WHERE image=? AND orderId=?
       UNION ALL SELECT id FROM complaints WHERE image=? AND orderId=?`,id,orderId,id,orderId,id,orderId))
    await audit(c,'查阅图片','orders',orderId,'图片 '+id+' '+reason)
  }else if(image.owner!==uid){
    permit(await db.one(`SELECT o.id FROM orders o JOIN (
      SELECT orderId,round FROM attachments WHERE image=? AND id NOT IN (SELECT id FROM removed_proofs) UNION ALL SELECT orderId,round FROM messages WHERE image=?
      ) m ON m.orderId=o.id AND m.round=o.round WHERE (o.publisherId=? OR o.runnerId=?) AND o.runnerId IS NOT NULL`,id,id,uid,uid))
  }
  return {url:'data:'+image.mime+';base64,'+(await imageBytes(db,image)).toString('base64')}
}
function incomeGuard(c){
  for(const k of ['userId','runnerId'])if(c.q[k]!=null)permit(integer(c.q[k])===c.uid)
}
export function registerUsers(route){
  route('POST','/auth/wechat-login',async c=>await login(c,'user'),'public')
  route('POST','/auth/demo',async c=>{
    check(c.config.demo,'未启用演示模式',404)
    const openid='demo:'+integer(c.b.account,1,4)
    if(openid==='demo:4'&&!await c.db.one('SELECT id FROM users WHERE openid=?',openid))await c.db.add('users',{openid,nickname:'周新雨',phone:'13800000004',campus:'主校区',area:'北区',created:c.now,updated:c.now})
    return await login({...c,openid},'user')
  },'public')
  route('POST','/admin/auth/login',async c=>await login(c,'admin'),'public')
  route('POST','/auth/logout',async c=>{await c.db.run('DELETE FROM sessions WHERE digest=?',digest(c.token))},'both')
  route('GET','/users/me',async c=>({...c.user,...await identity(c.db,c.uid),metrics:await c.db.one("SELECT count(*) total,sum(status='COMPLETED') completed FROM orders WHERE runnerId=?",c.uid)}))
  route('PUT','/users/me',async c=>{
    const {db,b,uid,now}=c
    const data={nickname:str(b.nickname,'昵称',30),phone:phone(b.phone),campus:str(b.campus,'校区',40,0),area:str(b.area,'区域',40,0),updated:now}
    if(b.avatar)data.avatar=await ownedImage(c,b.avatar)
    await db.update('users',uid,data)
    return await me(db,uid)
  })
  route('GET','/categories',async c=>await c.db.all('SELECT * FROM categories WHERE enabled=1 ORDER BY sort,id'))
  const addr='/users/me/addresses'
  route('GET',addr,async c=>await c.db.all('SELECT * FROM addresses WHERE userId=? ORDER BY isDefault DESC,updated DESC',c.uid))
  route('POST',addr,address)
  route('PUT',addr+'/:id',address)
  route('DELETE',addr+'/:id',async c=>{found((await c.db.run('DELETE FROM addresses WHERE id=? AND userId=?',c.id,c.uid)).changes)})
  route('PUT',addr+'/:id/default',async c=>{
    await c.db.run('UPDATE addresses SET isDefault=0 WHERE userId=?',c.uid)
    found((await c.db.run('UPDATE addresses SET isDefault=1 WHERE id=? AND userId=?',c.id,c.uid)).changes)
  })
  route('POST','/files/images',upload)
  route('GET','/files/images/:id',readImage,'both')
  const inbox='/users/me/notifications'
  route('GET',inbox,async c=>await c.db.page('SELECT *, (SELECT round FROM message_rounds WHERE id=notifications.id) round FROM notifications WHERE userId=?'+(c.q.group==='order'?" AND type IN ('MESSAGE','ORDER','COMPLAINT')":c.q.group==='system'?" AND type NOT IN ('MESSAGE','ORDER','COMPLAINT','ANNOUNCEMENT')":c.q.group==='announcement'?" AND type='ANNOUNCEMENT'":'')+(c.q.unread==='1'?' AND readAt IS NULL':''),[c.uid],c.q))
  route('GET',inbox+'/unread-count',async c=>await c.db.one('SELECT count(*) count FROM notifications WHERE userId=? AND readAt IS NULL',c.uid))
  route('PUT',inbox+'/:id/read',async c=>{found((await c.db.run('UPDATE notifications SET readAt=coalesce(readAt,?) WHERE id=? AND userId=?',c.now,c.id,c.uid)).changes)})
  route('GET','/users/me/income/summary',async c=>{
    incomeGuard(c)
    const month=Date.parse(day(c.now).slice(0,7)+'-01T00:00:00+08:00')
    const totals=async t=>await c.db.one("SELECT count(*) count,coalesce(sum(amount),0) amount FROM income WHERE runnerId=? AND status='VALID' AND completed>=?",c.uid,t)
    const start=Date.parse(day(c.now)+'T00:00:00+08:00')
    const since=start-((new Date(start+28800000).getUTCDay()+6)%7)*86400000
    const group=async (key,t)=>await c.db.all("SELECT "+key+" label,coalesce(sum(amount),0) amount,count(*) count FROM income WHERE runnerId=? AND status='VALID' AND completed>=? GROUP BY label ORDER BY label",c.uid,t)
    return {all:await totals(0),month:await totals(month),week:await totals(since),categories:await group('category',month),
      trend:await group(c.db.dialect==='mysql'?"DATE_FORMAT(FROM_UNIXTIME(completed/1000),'%Y-%m-%d')":"date(completed/1000,'unixepoch','+8 hours')",start-29*86400000)}
  })
  route('GET','/users/me/income/records',async c=>{
    incomeGuard(c)
    return await c.db.page('SELECT * FROM income WHERE runnerId=? AND completed>=? AND completed<?',[c.uid,...range(c.q)],c.q,'completed DESC,id DESC')
  })
  route('GET','/users/me/income/records/:id',async c=>found(await c.db.one('SELECT * FROM income WHERE runnerId=? AND id=?',c.uid,c.id)))
  route('GET','/announcements',async c=>{
    const args=[c.now,c.now,...range(c.q)]
    let query='SELECT id,title,category,top,publishAt,expireAt FROM announcements WHERE '+liveNotice+' AND publishAt>=? AND publishAt<?'
    if(c.q.category){query+=' AND category=?';args.push(c.q.category)}
    return await c.db.page(query,args,c.q,'top DESC,publishAt DESC,id DESC')
  })
  route('GET','/announcements/:id',async c=>found(await c.db.one("SELECT title,content,category,top,publishAt,expireAt,'青禾校园服务中心' source FROM announcements WHERE id=? AND "+liveNotice,c.id,c.now,c.now),'公告已下线或不可查看'))
}
