import { check,permit,state,found,str,integer,flag,choice,phone,contact,money,timestamp,number,notify,audit,complaintTypes } from './core.mjs'
import { canAccept,change,transitionEffects } from './policy.mjs'
import { recommend } from './recommend.mjs'

export const summary='id,no,title,categoryId,category,scene,pickup,destination,campus,area,destCampus,destArea,status,created,expected,reward'
const publicSummary=summary.replace('pickup,destination','pickupBrief AS pickup,destinationBrief AS destination')
const available="status='PENDING' AND (expected IS NULL OR expected>?) AND publisherId IN (SELECT id FROM users WHERE enabled=1)"
const active=['ACCEPTED','IN_PROGRESS','WAIT_CONFIRM']
const proofNames={PICKUP:'取件凭证',DELIVERY:'交付凭证',OTHER:'其他说明'}
export const getOrder=async ({db,id})=>found(await db.one('SELECT * FROM orders WHERE id=?'+db.lock,id),'订单不存在')
export const timeline=async (db,id)=>await db.all('SELECT * FROM events WHERE orderId=? ORDER BY id',id)
async function participant(c){
  const o=await getOrder(c)
  permit(o.publisherId===c.uid||o.runnerId===c.uid,'仅订单参与者可查看')
  return o
}
async function event(c,o,title,remark='',status=o.status,previous=o.status,recipients=[o.publisherId,o.runnerId]){
  const {db,uid,role,now}=c
  await db.add('events',{orderId:o.id,actor:uid,role:role==='admin'?'ADMIN':uid===o.publisherId?'USER':'RUNNER',
    previous,status,title,remark,created:now})
  for(const id of new Set(recipients.filter(Boolean)))await notify(c,id,'ORDER',title,'订单 '+o.no,{orderId:o.id})
}
async function location(c,key,addrKey,prefix){
  const {db,b,uid}=c
  const a=b[addrKey]?found(await db.one('SELECT * FROM addresses WHERE userId=? AND id=?',uid,integer(b[addrKey])),'常用地址不可用'):null
  if(a)state(b[key+'Version']==null||b[key+'Version']===a.updated,'地址已变动，请刷新并重新确认')
  const campus=prefix?'destCampus':'campus',area=prefix?'destArea':'area'
  const location=a?[a.building,a.room,a.detail].filter(Boolean).join(' '):str(b[key],prefix?'送达地点':'取件地点',200)
  // 地址簿的房间号和交接细节不进入大厅。手填地址只展示摘要。
  const brief=a?(a.building||a.label):location.replace(/\d{3,}(?=室|房|寝)/g,'***').slice(0,28)
  return {[key]:location,[key+'Brief']:brief,
    [campus]:a?a.campus:str(b[campus],'校区',40,0),[area]:a?a.area:str(b[area],'区域',40,0)}
}
function extraFields(scene,x){
  check(x&&typeof x==='object','请补充任务详情')
  if(scene==='EXPRESS')return {company:str(x.company,'快递公司',30,0),code:str(x.code,'取件码或运单号',80)}
  const item=str(x.item,scene==='PURCHASE'?'商品清单及规格':'物品名称',200)
  const quantity=integer(x.quantity,1,999)
  if(scene==='PURCHASE')return {item,quantity,budget:money(x.budget),substitute:flag(x.substitute??false),rule:str(x.rule,'替代说明',200,0)}
  return {item,quantity,handover:str(x.handover,'交接备注',200,0)}
}
export async function createOrder(c){
  const {db,b,uid,now}=c
  check(c.user.phone,'请先在个人资料中补充手机号')
  const requestId=str(b.requestId,'提交编号',100,6)
  state(!await db.one('SELECT id FROM orders WHERE publisherId=? AND requestId=?',uid,requestId),'该订单已发布，请查看我的订单')
  const cat=found(await db.one('SELECT * FROM categories WHERE enabled=1 AND id=?',integer(b.categoryId)),'分类不可用，请重新选择')
  const expected=timestamp(b.expected)
  check(!expected||expected>now,'期望完成时间应晚于当前时间')
  const title=str(b.title,'标题',40,2),description=str(b.description,'任务说明',500)
  const fields={no:number('QH'),publisherId:uid,categoryId:cat.id,category:cat.name,scene:cat.scene,title,description,
    ...await location(c,'pickup','pickupId',false),...await location(c,'destination','destinationId',true),
    contact:contact(b.contact),phone:phone(b.phone),expected,reward:money(b.reward),extra:JSON.stringify(extraFields(cat.scene,b.extra)),
    requestId,status:'PENDING',created:now,updated:now}
  const visible={...JSON.parse(fields.extra),title,description,pickup:fields.pickupBrief,destination:fields.destinationBrief,
    campus:fields.campus,area:fields.area,destCampus:fields.destCampus,destArea:fields.destArea}
  const secret=visible.code
  delete visible.code
  for(const v of Object.values(visible)){
    if(typeof v!=='string')continue
    check(!/1[3-9]\d{9}/.test(v)&&!(secret?.length>=4&&v.includes(secret)),'请从公开信息中移除手机号和取件码')
  }
  const id=await db.add('orders',fields)
  await event(c,{id,...fields},'已发布订单','','PENDING',null)
  return {id,no:fields.no,status:fields.status}
}
async function list(c,scope){
  const {q,uid,db,now}=c
  const hall=['hall','recommend'].includes(scope)
  let query='SELECT '+(hall?publicSummary:summary)+' FROM orders WHERE '+(hall?available+' AND publisherId<>?':scope==='published'?'publisherId=?':'runnerId=?')
  const args=hall?[now,uid]:[uid]
  if(q.categoryId){query+=' AND categoryId=?';args.push(integer(q.categoryId))}
  if(hall&&q.area){query+=' AND (area=? OR destArea=?)';args.push(q.area,q.area)}
  if(hall&&q.urgent==='1'){query+=' AND expected<=?';args.push(now+1800000)}
  if(!hall&&q.active==='1')query+=" AND status IN ('ACCEPTED','IN_PROGRESS','WAIT_CONFIRM')"
  if(!hall&&q.status){query+=' AND status=?';args.push(q.status)}
  if(q.keyword){query+=' AND instr(title,?)>0';args.push(str(q.keyword,'关键词',40))}
  const sort=q.sort==='reward'?'reward DESC,id DESC':q.sort==='deadline'?'expected IS NULL,expected,id':q.sort==='oldest'?'created,id':'created DESC,id DESC'
  const result=scope==='recommend'?await recommend(c,query,args):await db.page(query,args,q,sort)
  if(hall){
    result.areas=(await db.all("SELECT DISTINCT area FROM (SELECT area FROM orders WHERE "+available+" AND publisherId<>? UNION SELECT destArea FROM orders WHERE "+available+" AND publisherId<>?) AS all_areas WHERE area<>'' ORDER BY area",now,uid,now,uid)).map(x=>x.area)
    const source=scope==='recommend'&&!result.fallback?'recommend':'hall'
    const insert="INSERT INTO impressions(userId,orderId,round,source,score,created) SELECT ?,id,round,?,?,? FROM orders WHERE id=?"
    for(const row of result.records){
      const args=[uid,source,row.score??null,now,row.id]
      if(db.dialect==='mysql')await db.run(insert+" ON DUPLICATE KEY UPDATE created=?,score=?",...args,now,row.score??null)
      else await db.run(insert+" ON CONFLICT(userId,orderId,round,source) DO UPDATE SET created=excluded.created,score=excluded.score",...args)
    }
  }else{
    const group=scope==='published'?'publisherId':'runnerId'
    result.counts=Object.fromEntries((await db.all('SELECT status,count(*) n FROM orders WHERE '+group+'=? GROUP BY status',uid)).map(x=>[x.status,x.n]))
  }
  return result
}
async function detail(c){
  const {db,uid,id,now}=c,o=await getOrder(c)
  const owner=uid===o.publisherId,runner=uid===o.runnerId
  const extra=JSON.parse(o.extra)
  if(!owner&&!runner){
    permit(await db.one('SELECT id FROM orders WHERE id=? AND '+available,id,now),'订单已不可接取')
    delete extra.code
    return {...await db.one('SELECT '+publicSummary+',description FROM orders WHERE id=?',id),extra,viewer:'VISITOR'}
  }
  const other=owner?o.runnerId:o.publisherId
  if(runner&&!active.includes(o.status)){delete extra.code;delete o.phone;delete o.contact}
  const peer=other?await db.one('SELECT nickname,phone FROM users WHERE id=?',other):null
  return {...o,extra,peer:peer?.nickname,peerPhone:active.includes(o.status)?peer?.phone:undefined,
    incomeRecorded:!!await db.one("SELECT id FROM income WHERE orderId=? AND status='VALID'",id),viewer:owner?'USER':'RUNNER',timeline:await timeline(db,id),
    attachments:await db.all('SELECT * FROM attachments WHERE orderId=? AND round=? AND id NOT IN (SELECT id FROM removed_proofs)',id,o.round),
    evaluation:await db.one("SELECT rating,CASE WHEN hidden=0 THEN content ELSE '评价内容已隐藏' END content FROM evaluations WHERE orderId=?",id)}
}
export async function transition(c,action){
  const {db,uid,id,b,now,role}=c,o=await getOrder(c)
  let next,title,reason='',runnerId=o.runnerId,round=o.round
  const requireStatus=s=>state(o.status===s,action==='accept'?'该订单已被接取或关闭':o.status==='COMPLETED'?'订单已完成':'订单状态不支持此操作')
  if(role==='admin'){
    reason=str(b.reason,'处理原因',500)
    if(b.round!=null)checkRound(c,o)
    if(action==='close'){
      state(['PENDING',...active].includes(o.status))
      next='CANCELLED';title='管理员关闭订单'
    }else if(action==='reverse'){
      requireStatus('COMPLETED')
      next='CANCELLED';title='管理员撤销完成'
      await db.run("UPDATE income SET status='REVERSED',reversed=?,reason=? WHERE orderId=? AND status='VALID'",now,reason,id)
    }else if(action==='complete'){
      requireStatus('WAIT_CONFIRM')
      next='COMPLETED';title='管理员核实完成'
    }else{
      check(action==='release')
      requireStatus('ACCEPTED')
      runnerId=null;next='PENDING';title='管理员解除接单'
    }
    await audit(c,title,'orders',id,o.status+' → '+next+' '+reason)
  }else if(action==='accept'){
    permit(o.publisherId!==uid,'不能接取自己发布的订单')
    check(c.user.phone,'请先在个人资料中补充手机号')
    requireStatus('PENDING')
    state(await db.one('SELECT id FROM orders WHERE id=? AND '+available,id,now),'订单已过期或不可接取')
    await canAccept(c)
    runnerId=uid;round++;next='ACCEPTED';title='跑腿员已接单'
  }else if(action==='cancel'){
    if(o.publisherId===uid){
      requireStatus('PENDING');next='CANCELLED';title='发布者取消订单'
    }else{
      permit(runnerId===uid);requireStatus('ACCEPTED')
      runnerId=null;next='PENDING';title='跑腿员放弃任务'
    }
    reason=str(b.reason,'取消或放弃原因',500)
  }else if(action==='confirm-completion'){
    permit(o.publisherId===uid,'仅发布者可以确认完成')
    requireStatus('WAIT_CONFIRM');next='COMPLETED';title='发布者确认完成'
  }else{
    permit(runnerId===uid,'仅承接者可以更新进度')
    if(action==='start'){
      requireStatus('ACCEPTED');next='IN_PROGRESS';title='已开始执行'
    }else{
      check(action==='submit-completion')
      requireStatus('IN_PROGRESS')
      const proofs=(await db.all('SELECT type FROM attachments WHERE orderId=? AND round=? AND id NOT IN (SELECT id FROM removed_proofs)',id,round)).map(a=>a.type)
      state(o.scene!=='EXPRESS'||proofs.includes('PICKUP'),'请先上传取件凭证')
      state(proofs.includes('DELIVERY'),'请先上传交付凭证')
      next='WAIT_CONFIRM';title='已送达，等待确认'
    }
  }
  if(role!=='admin'&&b.round!=null&&action!=='accept')checkRound(c,o)
  const changed=await db.run(`UPDATE orders SET status=?,runnerId=?,round=?,updated=?,completed=?,cancelReason=?
    WHERE id=? AND status=? AND round=?`,next,runnerId,round,now,next==='COMPLETED'?now:o.completed,next==='CANCELLED'?reason:null,id,o.status,o.round)
  state(changed.changes===1)
  await transitionEffects(c,o,next,runnerId)
  if(next==='COMPLETED'&&role==='user'){
    await db.add('income',{orderId:id,runnerId,no:o.no,category:o.category,amount:o.reward,completed:now})
  }
  await event(c,o,title,reason,next,o.status,[o.publisherId,runnerId,o.runnerId])
  return {id,status:next}
}
async function evaluate(c){
  const {db,id,b,uid,now}=c,o=await getOrder(c)
  permit(o.publisherId===uid)
  state(o.status==='COMPLETED','完成订单后方可评价')
  state(!await db.one('SELECT id FROM evaluations WHERE orderId=?',id),'已评价，请勿重复提交')
  await db.add('evaluations',{orderId:id,publisherId:uid,runnerId:o.runnerId,rating:integer(b.rating,1,5),content:str(b.content,'评价内容',500,0),created:now})
  if(+b.rating===5)await change(c,o.runnerId,id,'FIVE','five:'+id,2,'收到五星评价')
  await event(c,o,'发布者已评价')
}
export async function ownedImage({db,uid},value){
  const image=integer(value)
  permit(await db.one('SELECT id FROM images WHERE id=? AND owner=? AND id NOT IN (SELECT image FROM applications WHERE image IS NOT NULL)',image,uid),'图片不存在或不属于你')
  return image
}
async function proof(c){
  const {db,id,uid,b,now}=c,o=await participant(c)
  permit(uid===o.runnerId)
  state(['ACCEPTED','IN_PROGRESS'].includes(o.status),'当前状态不能上传凭证')
  const type=choice(b.type,Object.keys(proofNames)),image=await ownedImage(c,b.image)
  checkRound(c,o)
  const types=(await db.all('SELECT type FROM attachments WHERE orderId=? AND round=? AND id NOT IN (SELECT id FROM removed_proofs)',id,o.round)).map(x=>x.type)
  types.push(type)
  const required=o.scene==='EXPRESS'?['PICKUP','DELIVERY']:['DELIVERY']
  check(types.length+required.filter(t=>!types.includes(t)).length<=9,'最多 9 张，请为必需凭证留出位置或先移除旧图')
  state(!await db.one('SELECT id FROM attachments WHERE image=?',image),'该凭证已提交')
  await db.add('attachments',{orderId:id,round:o.round,sender:uid,type,image,remark:str(b.remark,'说明',300,0),created:now})
  await event(c,o,'已上传'+proofNames[type])
}
function checkRound(c,o){
  const round=c.method==='GET'?c.q.round:c.b.round
  state(round==null?o.round<=1:integer(round,0)===o.round,'接单人已变更，请退出后重新进入订单')
}
async function removeProof(c){
  const o=await participant(c)
  permit(o.runnerId===c.uid)
  checkRound(c,o)
  state(['ACCEPTED','IN_PROGRESS'].includes(o.status),'凭证已锁定')
  const proof=found(await c.db.one('SELECT * FROM attachments WHERE id=? AND orderId=? AND round=? AND sender=? AND id NOT IN (SELECT id FROM removed_proofs)',integer(c.b.id),c.id,o.round,c.uid))
  await c.db.add('removed_proofs',{id:proof.id,created:c.now})
  await event(c,o,'已移除'+proofNames[proof.type])
}
async function messages(c){
  const {db,id,uid,b,q,now,method}=c,o=await participant(c)
  state(o.runnerId,'尚未接单，暂不能沟通')
  if(method==='GET'){
    if(q.round!=null)checkRound(c,o)
    return {...await db.page('SELECT * FROM messages WHERE orderId=? AND round=?',[id,o.round],q),round:o.round,open:active.includes(o.status)}
  }
  checkRound(c,o)
  state(active.includes(o.status),'订单已结束，消息仅可查看')
  const image=b.image?await ownedImage(c,b.image):null
  const content=str(b.content,'消息',1000,image?0:1)
  if(image)state(!await db.one('SELECT id FROM messages WHERE image=?',image),'图片已发送')
  await db.add('messages',{orderId:id,round:o.round,sender:uid,content,image,created:now})
  const note=await notify(c,uid===o.runnerId?o.publisherId:o.runnerId,'MESSAGE','收到新的订单消息','订单 '+o.no,{orderId:id})
  await db.add('message_rounds',{id:note,round:o.round})
}
async function complain(c){
  const {db,id,uid,b,now}=c,o=await participant(c)
  state(!await db.one("SELECT id FROM complaints WHERE orderId=? AND round=? AND userId=? AND status IN ('PENDING','PROCESSING')",id,o.round,uid),'此订单已有待处理的投诉')
  checkRound(c,o)
  const no=number('TS')
  const caseId=await db.add('complaints',{no,orderId:id,round:o.round,userId:uid,type:choice(b.type,complaintTypes),
    description:str(b.description,'问题描述',1000),image:b.image?await ownedImage(c,b.image):null,created:now})
  if(o.runnerId)await db.add('complaint_runners',{id:caseId,runnerId:o.runnerId})
  await notify(c,uid,'COMPLAINT','投诉已提交','投诉编号 '+no,{orderId:id,complaintId:caseId})
  return {id:caseId,no}
}
export function registerOrders(route){
  route('GET','/orders',async c=>await list(c,'hall'))
  route('GET','/orders/recommendations',async c=>await list(c,'recommend'))
  for(const scope of ['published','accepted'])route('GET','/orders/mine/'+scope,async c=>await list(c,scope))
  route('POST','/orders',createOrder)
  route('GET','/orders/:id',detail)
  for(const a of ['accept','cancel','start','submit-completion','confirm-completion'])route('POST','/orders/:id/'+a,async c=>await transition(c,a))
  route('POST','/orders/:id/evaluations',evaluate)
  route('GET','/orders/:id/timeline',async c=>await timeline(c.db,(await participant(c)).id))
  route('GET','/orders/:id/attachments',async c=>await c.db.all('SELECT * FROM attachments WHERE orderId=? AND round=? AND id NOT IN (SELECT id FROM removed_proofs)',c.id,(await participant(c)).round))
  route('POST','/orders/:id/attachments',proof)
  route('POST','/orders/:id/attachments/remove',removeProof)
  for(const method of ['GET','POST'])route(method,'/orders/:id/messages',messages)
  route('POST','/orders/:id/complaints',complain)
  route('GET','/complaints/mine',async c=>await c.db.page('SELECT * FROM complaints WHERE userId=?',[c.uid],c.q))
}
