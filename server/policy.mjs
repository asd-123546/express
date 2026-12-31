import {audit,notify,permit,state,check,integer,found,str,choice} from './core.mjs'

export const defaults={region:30,preference:25,time:20,reward:15,fresh:10,cap:5,startMinutes:30,confirmMinutes:1440}
export const settings=async db=>JSON.parse((await db.one('SELECT value FROM settings WHERE id=1'))?.value||'null')||defaults
export async function configure(c){
  const value={}
  for(const k of Object.keys(defaults)){
    value[k]=k==='cap'?integer(c.b[k],1,50):k.endsWith('Minutes')?integer(c.b[k],1,10080):integer(c.b[k],0,100)
  }
  check(value.region+value.preference+value.time+value.reward+value.fresh===100,'五项权重之和须为 100')
  const before=await settings(c.db)
  const json=JSON.stringify(value)
  if(c.db.dialect==='mysql')await c.db.run('INSERT INTO settings(id,value) VALUES(1,?) ON DUPLICATE KEY UPDATE value=?',json,json)
  else await c.db.run('INSERT OR REPLACE INTO settings VALUES(1,?)',json)
  await audit(c,'调整系统参数','settings',1,JSON.stringify({before,after:value}))
  return value
}
export async function initDemo(db,config){
  if(config.demo)await db.run(`INSERT ${db.dialect==='mysql'?'IGNORE':'OR IGNORE'} INTO applications(userId,status,created,handled,reason)
    SELECT id,'APPROVED',created,created,'演示账号预置认证' FROM users WHERE openid IN ('demo:1','demo:2','demo:3')`)
}
export async function identity(db,id){
  const balance=(await db.one('SELECT balance FROM credits WHERE userId=? ORDER BY id DESC LIMIT 1',id))?.balance??80
  const verification=(await db.one('SELECT status FROM applications WHERE userId=? ORDER BY id DESC LIMIT 1',id))?.status||'NONE'
  const cap=balance<60?0:balance<80?1:(await settings(db)).cap
  const grade=balance>=90?'优秀':balance>=80?'正常':balance>=60?'限制接单':'暂停接单'
  return {balance,verification,cap,grade}
}
export async function canAccept({db,uid}){
  if(db.lock)await db.one('SELECT id FROM users WHERE id=? FOR UPDATE',uid)
  const info=await identity(db,uid)
  permit(info.verification==='APPROVED','请先到我的页面完成跑腿员认证')
  permit(info.cap,'信用分低于 60，暂时无法接单，可在信用记录中申诉')
  check((await db.one("SELECT count(*) n FROM orders WHERE runnerId=? AND status IN ('ACCEPTED','IN_PROGRESS','WAIT_CONFIRM')",uid)).n<info.cap,'当前最多可同时接 '+info.cap+' 单，请先完成已有订单')
}
export async function change(c,userId,orderId,rule,ref,amount,reason){
  const {db,now}=c
  state(!await db.one('SELECT id FROM credits WHERE ref=?',ref),'该事项已经计分')
  if(db.lock)await db.one('SELECT id FROM users WHERE id=? FOR UPDATE',userId)
  const old=(await identity(db,userId)).balance,balance=Math.max(0,Math.min(100,old+amount)),delta=balance-old
  const id=await db.add('credits',{userId,orderId,rule,ref,delta,balance,reason,created:now,adminId:c.role==='admin'?c.uid:null})
  if(c.role==='admin')await audit(c,'信用调整','credits',id,'用户 '+userId+' '+old+' → '+balance+' '+reason)
  await notify(c,userId,'CREDIT','信用分更新',reason+'，当前 '+balance+' 分')
}
export async function transitionEffects(c,o,next,runnerId){
  const {db,now,id,role}=c
  if(next==='ACCEPTED'){
    const latest='userId=? AND orderId=? AND round=? ORDER BY created DESC,id DESC LIMIT 1'
    const filter=db.dialect==='mysql'?latest:'id=(SELECT id FROM impressions WHERE '+latest+')'
    await db.run('UPDATE impressions SET accepted=? WHERE '+filter,now,runnerId,id,o.round)
  }
  if(next==='PENDING'&&role==='user')await change(c,o.runnerId,id,'ABANDON','leave:'+id+':'+o.round,-3,'开始前放弃任务')
  if(next==='COMPLETED')await change(c,runnerId,id,'COMPLETE','done:'+id,1,'完成订单')
  if(o.status==='COMPLETED'&&next==='CANCELLED'){
    for(const row of await db.all("SELECT * FROM credits WHERE orderId=? AND rule IN ('COMPLETE','FIVE')",id)){
      await change(c,row.userId,id,'REVERSE','reverse:'+row.id,-row.delta,'撤销完成，冲回原奖励')
    }
  }
}
export async function penalty(c){
  const {db,b,id}=c,rule=choice(b.rule,['LATE','COMPLAINT','FRAUD'])
  const reason=str(b.reason,'核实依据',300,2)
  let target
  if(rule==='LATE'){
    target=found(await db.one("SELECT runnerId,orderId,round FROM alerts WHERE id=? AND stage='IN_PROGRESS'",id))
  }else{
    target=found(await db.one(`SELECT r.runnerId,p.orderId,p.round,p.type FROM complaints p JOIN complaint_runners r ON p.id=r.id
      JOIN orders o ON p.orderId=o.id WHERE p.id=? AND p.status='RESOLVED' AND p.userId=o.publisherId`,id),'须先核实并处理发布者对跑腿员的投诉')
    check(rule!=='FRAUD'||target.type==='FALSE','仅虚假完成投诉可选择此项')
  }
  check(target.runnerId,'无可核实的跑腿员')
  const [delta,title]={LATE:[-5,'有责超时'],COMPLAINT:[-10,'投诉成立'],FRAUD:[-20,'虚假完成']}[rule]
  await change(c,target.runnerId,target.orderId,rule,(rule==='LATE'?'late:':'case:')+target.orderId+':'+target.round,delta,title+' · '+reason)
}
export async function appeal(c){
  const {db,id,uid,now,b}=c
  const entry=found(await db.one('SELECT * FROM credits WHERE userId=? AND id=? AND delta<0',uid,id))
  state(!await db.one('SELECT id FROM appeals WHERE creditId=?',entry.id),'此记录已提交申诉')
  await db.add('appeals',{userId:uid,creditId:id,content:str(b.content,'申诉说明',500,2),created:now})
}
export async function resolveAppeal(c){
  const {db,id,b,now,uid}=c
  const a=found(await db.one('SELECT * FROM appeals WHERE id=?'+db.lock,id))
  state(a.status==='PENDING','该申诉已处理')
  const status=choice(b.status,['APPROVED','REJECTED']),result=str(b.result,'处理意见',300)
  await db.update('appeals',id,{status,result,handled:now,adminId:uid})
  if(status==='APPROVED'){
    const row=await db.one('SELECT * FROM credits WHERE id=?',a.creditId)
    await change(c,a.userId,row.orderId,'REFUND','appeal:'+id,-row.delta,'申诉通过，返还扣分')
  }
  await audit(c,'处理申诉','appeals',id,'PENDING → '+status+' '+result)
  await notify(c,a.userId,'CREDIT',status==='APPROVED'?'申诉通过':'申诉驳回',result)
}
export async function sweep(db,now){
  const s=await settings(db),c={db,now}
  const due=await db.all(`SELECT * FROM orders WHERE (status='PENDING' AND expected<=?) OR (
    ((status='ACCEPTED' AND (updated<=? OR expected<=?)) OR (status='IN_PROGRESS' AND expected<=?) OR (status='WAIT_CONFIRM' AND updated<=?))
    AND NOT EXISTS (SELECT 1 FROM alerts WHERE orderId=orders.id AND round=orders.round AND stage=orders.status))`+db.lock,
    now,now-s.startMinutes*60000,now,now,now-s.confirmMinutes*60000)
  for(const o of due){
    const {id:orderId,status:previous,round,runnerId}=o
    const title={PENDING:'逾期无人接单，订单已过期',ACCEPTED:'订单长时间未开始或已到期，请联系对方',IN_PROGRESS:'已超过期望送达时间，请沟通进度',WAIT_CONFIRM:'交付待确认，请核实订单'}[previous]
    const status=previous==='PENDING'?'EXPIRED':previous
    if(status==='EXPIRED')await db.update('orders',orderId,{status,updated:now})
    else await db.add('alerts',{orderId,round,runnerId,stage:previous,created:now})
    await db.add('events',{orderId,actor:0,role:'SYSTEM',previous,status,title,created:now})
    for(const id of [o.publisherId,runnerId].filter(Boolean))await notify(c,id,'ORDER',title,'订单 '+o.no,{orderId})
  }
}
