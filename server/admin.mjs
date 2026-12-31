import { check,found,state,flag,integer,choice,str,timestamp,range,sceneList,audit,notify,distribute } from './core.mjs'
import { getOrder,transition,timeline,summary } from './orders.mjs'
import {identity} from './policy.mjs'
import { dashboard } from './stats.mjs'
import {reconciliation} from './reconciliation.mjs'

const userFields="id,nickname,CASE WHEN phone<>'' THEN substr(phone,1,3)||'****'||substr(phone,-4) ELSE '' END phone,campus,area,enabled,created"
const caseStates={PROCESSING:'处理中',RESOLVED:'已处理',REJECTED:'已驳回'}
async function table(c,base,filters,keyword,clock='created',sort='id DESC'){
  const {db,q}=c,args=[]
  let query=base+' WHERE 1=1'
  for(const key of filters)if(q[key]!=null&&q[key]!==''){
    query+=' AND '+key+'=?';args.push(q[key])
  }
  if(q.keyword&&keyword){
    query+=' AND ('+keyword.map(k=>'instr('+k+',?)>0').join(' OR ')+')'
    args.push(...keyword.map(()=>str(q.keyword,'关键词')))
  }
  if(q.from||q.to){query+=' AND '+clock+'>=? AND '+clock+'<?';args.push(...range(q))}
  return await db.page(query,args,q,sort)
}
async function toggle(table,c){
  const enabled=flag(c.b.enabled),before=found(await c.db.one('SELECT enabled FROM '+table+' WHERE id=?',c.id))
  found((await c.db.update(table,c.id,{enabled,updated:c.now})).changes)
  if(!enabled&&table==='users')await c.db.run("DELETE FROM sessions WHERE role='user' AND account=?",c.id)
  await audit(c,enabled?'启用':'停用',table,c.id,before.enabled+' → '+enabled)
}
async function category(c){
  const {db,id,b,now}=c
  const old=id?found(await db.one('SELECT * FROM categories WHERE id=?',id)):null
  const code=old?.code||str(b.code,'分类编码',30)
  check(/^[A-Z][A-Z0-9_]*$/.test(code),'分类编码请使用大写字母、数字和下划线')
  state(!await db.one('SELECT id FROM categories WHERE code=? AND id<>?',code,id||0),'分类编码已存在')
  const data={code,name:str(b.name,'分类名称',20),description:str(b.description,'说明',200,0),scene:old?.scene||choice(b.scene,sceneList),
    sort:integer(b.sort??0,0,9999),updated:now}
  if(id)await db.update('categories',id,data)
  const key=id||await db.add('categories',{...data,created:now})
  await audit(c,id?'编辑分类':'新增分类','categories',key,JSON.stringify({before:old?.name,after:data.name,sort:[old?.sort,data.sort]}))
  return {id:key}
}
async function announcement(c){
  const {db,id,uid,b,now}=c
  const old=id?found(await db.one('SELECT * FROM announcements WHERE id=?',id)):null
  const data={title:str(b.title,'标题',150),content:str(b.content,'公告正文',10000),
    category:choice(b.category,['NOTICE','SERVICE','ACTIVITY']),top:flag(b.top??false),
    publishAt:timestamp(b.publishAt)||(old?.status==='PUBLISHED'?old.publishAt:null),expireAt:timestamp(b.expireAt),updated:now}
  check(!/1[3-9]\d{9}|取件码\s*[：:]?\s*[\d-]+/.test(data.title+data.content),'请勿在公告中发布手机号或取件码')
  check(!data.expireAt||data.expireAt>(data.publishAt||now),'有效期须晚于发布时间')
  if(id)await db.update('announcements',id,data)
  const key=id||await db.add('announcements',{...data,adminId:uid,created:now})
  await audit(c,id?'编辑公告':'新增草稿','announcements',key,JSON.stringify({before:old?.title,after:data.title,top:[old?.top,data.top]}))
  await distribute(db,now)
  return {id:key}
}
async function publish(c,on){
  const {db,id,now,uid}=c
  const a=found(await db.one('SELECT * FROM announcements WHERE id=?',id))
  state((a.status==='PUBLISHED')!==on,'公告状态已变化')
  const publishAt=Math.max(a.publishAt||0,now)
  if(on)check(!a.expireAt||a.expireAt>publishAt,'请先更新公告有效期')
  await db.update('announcements',id,on?{status:'PUBLISHED',publishAt,publisher:uid,updated:now}:{status:'OFFLINE',updated:now})
  await audit(c,on?'发布公告':'下线公告','announcements',id,a.status+' → '+(on?'PUBLISHED':'OFFLINE'))
  await distribute(db,now)
}
async function handleCase(c){
  const {db,id,b,now,uid}=c
  const row=found(await db.one('SELECT * FROM complaints WHERE id=?'+db.lock,id))
  const status=choice(b.status,Object.keys(caseStates)),result=str(b.result,'处理意见',1000)
  state(['PENDING','PROCESSING'].includes(row.status)&&row.status!==status,'投诉已处理或状态重复')
  await db.update('complaints',id,{status,result,adminId:uid,handled:now})
  await audit(c,'处理投诉','complaints',id,row.status+' → '+status+' '+result)
  await notify(c,row.userId,'COMPLAINT','投诉'+caseStates[status],row.no+' '+result.slice(0,300),{orderId:row.orderId,complaintId:id})
}
export function registerAdmin(register){
  const route=(m,p,h)=>register(m,'/admin'+p,h,'admin')
  route('GET','/dashboard',dashboard)
  route('GET','/reconciliation',reconciliation)
  for(const [path,key] of Object.entries({'orders/trend':'trend','orders/category':'category','orders/status':'status','users/trend':'growth','runners/ranking':'ranking','orders/rates':'rates'})){
    route('GET','/statistics/'+path,async c=>(await dashboard(c))[key])
  }
  route('GET','/users',async c=>await table(c,'SELECT '+userFields+' FROM users',['enabled','id'],['nickname','id']))
  route('GET','/users/:id',async c=>({...found(await c.db.one('SELECT '+userFields+' FROM users WHERE id=?',c.id)),...await identity(c.db,c.id)}))
  route('PUT','/users/:id/status',async c=>await toggle('users',c))
  route('GET','/categories',async c=>await c.db.all('SELECT * FROM categories ORDER BY sort,id'))
  route('POST','/categories',category)
  route('PUT','/categories/:id',category)
  route('PUT','/categories/:id/status',async c=>await toggle('categories',c))
  route('GET','/orders',async c=>await table(c,'SELECT '+summary+',publisherId,runnerId FROM orders',['publisherId','runnerId','categoryId','status'],['no','title'],'created','created DESC,id DESC'))
  route('GET','/orders/:id',async c=>{
    const o=await getOrder(c),extra=JSON.parse(o.extra)
    delete extra.code
    delete o.requestId
    delete o.phone
    delete o.contact
    return {...o,extra,timeline:await timeline(c.db,c.id),evaluation:await c.db.one('SELECT * FROM evaluations WHERE orderId=?',c.id),
      people:await c.db.all('SELECT '+userFields+' FROM users WHERE id IN (?,?)',o.publisherId,o.runnerId)}
  })
  route('POST','/orders/:id/handle',async c=>await transition(c,c.b.action))
  route('PUT','/orders/:id/evaluation',async c=>{
    const reason=str(c.b.reason,'处理原因',200),hidden=flag(c.b.hidden)
    found((await c.db.run('UPDATE evaluations SET hidden=? WHERE orderId=?',hidden,c.id)).changes)
    await audit(c,hidden?'隐藏评价':'恢复评价','orders',c.id,(hidden?'展示 → 隐藏 ':'隐藏 → 展示 ')+reason)
  })
  route('POST','/orders/:id/review',async c=>{
    const order=await getOrder(c),reason=str(c.b.reason,'查阅事由',200)
    const round=integer(c.b.round??order.round,0,order.round)
    await audit(c,'查阅订单沟通和凭证','orders',c.id,'轮次 '+round+' '+reason)
    return {messages:await c.db.page('SELECT * FROM messages WHERE orderId=? AND round=?',[c.id,round],c.q),
      proofs:await c.db.all('SELECT *,id IN (SELECT id FROM removed_proofs) removed FROM attachments WHERE orderId=? AND round=?',c.id,round)}
  })
  route('GET','/complaints',async c=>await table(c,'SELECT * FROM complaints',['type','status','orderId'],['no','description']))
  route('GET','/complaints/:id',async c=>{
    const row=found(await c.db.one('SELECT * FROM complaints WHERE id=?',c.id))
    await audit(c,'查看投诉详情','complaints',c.id)
    const canScore=row.status==='RESOLVED'&&!!await c.db.one('SELECT r.runnerId FROM complaint_runners r JOIN orders o ON o.id=? AND o.publisherId=? WHERE r.id=?',row.orderId,row.userId,row.id)&&!await c.db.one('SELECT id FROM credits WHERE ref=?','case:'+row.orderId+':'+row.round)
    return {...row,canScore,order:await c.db.one('SELECT '+summary+' FROM orders WHERE id=?',row.orderId),
      actions:await c.db.all("SELECT * FROM audit WHERE subject='complaints' AND target=? AND action='处理投诉' ORDER BY id",c.id)}
  })
  route('PUT','/complaints/:id/status',handleCase)
  route('GET','/announcements',async c=>await table(c,'SELECT * FROM announcements',['category','status'],['title'],'publishAt','updated DESC,id DESC'))
  route('GET','/announcements/:id',async c=>found(await c.db.one('SELECT * FROM announcements WHERE id=?',c.id)))
  route('POST','/announcements',announcement)
  route('PUT','/announcements/:id',announcement)
  route('PUT','/announcements/:id/publish',async c=>await publish(c,true))
  route('PUT','/announcements/:id/offline',async c=>await publish(c,false))
  route('GET','/audit',async c=>await table(c,'SELECT * FROM audit',['subject','target'],['action','detail']))
}
