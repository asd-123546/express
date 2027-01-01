import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {random} from './fixture.mjs'

export async function regression({base,db,password,root:dir}){
const root=join(dir,'backups')
const waitForAlerts=async n=>{
  for(let i=0;i<50;i++){
    if((await db.one("SELECT COUNT(*) n FROM alerts")).n>=n)return
    await new Promise(done=>setTimeout(done,150))
  }
  throw Error('定时提醒尚未生成')
}
const request=token=>async(path,data,status=200,method=data?'POST':'GET')=>{
  const response=await fetch(base+path,{
    method,headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(data)})
  const result=await response.json()
  assert.equal(response.status,status,path+' '+result.message)
  return result.data
}
const anon=request('')
const user=async account=>request((await anon('/auth/demo',{account})).token)
const put=(fn,path,data,code)=>fn(path,data,code,'PUT')
const pic='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
const upload=async fn=>(await fn('/files/images',{data:pic})).id
const order=(extra={})=>({requestId:random(),categoryId:1,title:'测试快递',description:'注意轻放',pickup:'仓库',destination:'北门',
  contact:'林同学',phone:'13800000001',extra:{code:'A1234'},...extra})
  const admin=request((await anon('/admin/auth/login',{username:'admin',password})).token)
  const [a,b,c,d]=await Promise.all([1,2,3,4].map(user))
  const create=async()=>'/orders/'+(await a('/orders',order())).id
  const p=await create(),id=Number(p.split('/').pop())
  await d(p+'/accept',{},403)
  const apply={realName:'周新雨',student:'STU001',college:'测试学院',phone:'13800000004',image:await upload(d)}
  await d('/runner',apply)
  assert.match((await d('/orders/recommendations')).blockedReason,/审核中/)
  await d('/runner',apply,409)
  await a('/files/images/'+apply.image,undefined,403)
  await a('/admin/applications',undefined,403)
  const first='/admin/applications/'+(await d('/runner')).id
  const saved=await db.one('SELECT bytes FROM images WHERE id=?',apply.image)
  assert.equal((await admin(first+'/view',{})).url,'data:image/png;base64,'+saved.bytes.toString('base64'))
  await put(admin,first,{status:'REJECTED',reason:'图片需补充'})
  await d('/runner',{...apply,image:await upload(d)})
  const second='/admin/applications/'+(await d('/runner')).id
  await put(admin,second,{status:'APPROVED',reason:'已核实'})
  await put(admin,second,{status:'APPROVED',reason:'重复'},409)
  await d(p+'/accept',{})
  await d(p+'/messages',{image:apply.image,round:1},403)
  console.log('PASS 未认证拦截、材料隔离、驳回重提、审批与接单')
  await d(p+'/cancel',{reason:'临时有课'})
  assert.equal((await d('/users/me')).balance,77)
  const loss=(await d('/credits')).records[0]
  await d('/credits/'+loss.id+'/appeal',{content:'请复核'})
  const appeal=(await admin('/admin/appeals')).records[0]
  await put(admin,'/admin/appeals/'+appeal.id,{status:'APPROVED',result:'核实同意'})
  assert.equal((await d('/users/me')).balance,80)
  await put(admin,'/admin/appeals/'+appeal.id,{status:'APPROVED',result:'重复'},409)
  await c(p+'/accept',{})
  await a(p+'/messages',{round:1,content:'旧草稿'},409)
  await a(p+'/messages',{content:'旧客户端'},409)
  await a(p+'/messages?round=1',undefined,409)
  assert.equal((await c(p+'/messages')).total,0)
  await a(p+'/messages',{round:2,content:'重新确认'})
  await c(p+'/start',{})
  const attach=async(type,status)=>c(p+'/attachments',{round:2,type,image:await upload(c)},status)
  for(let i=0;i<8;i++)await attach('PICKUP')
  await attach('PICKUP',400)
  await attach('DELIVERY')
  const removed=(await c(p+'/attachments')).find(x=>x.type==='DELIVERY')
  await c(p+'/attachments/remove',{round:2,id:removed.id})
  await a('/files/images/'+removed.image,undefined,403)
  await c(p+'/submit-completion',{},409)
  await attach('DELIVERY')
  console.log('PASS 申诉返分、换人旧消息拦截、预留和替换交付凭证')
  const addr='/users/me/addresses',loc=(await a(addr))[0]
  await put(a,addr+'/'+loc.id,{...loc,detail:'新地址'})
  await a('/orders',order({destinationId:loc.id,destinationVersion:loc.updated}),409)
  const q=await create(),qid=Number(q.split('/').pop())
  await db.run('UPDATE orders SET expected=? WHERE id IN (?,?)',Date.now()-1,qid,id)
  await waitForAlerts(1)
  assert.equal((await a(q)).status,'EXPIRED')
  await b(q+'/accept',{},409)
  assert.equal((await admin('/admin'+q)).status,'EXPIRED')
  const alert=(await admin('/admin/alerts')).records[0]
  assert.equal(alert.orderId,id)
  await new Promise(done=>setTimeout(done,650))
  assert.equal((await admin('/admin/alerts')).total,1)
  const balance=(await c('/users/me')).balance
  await admin('/admin/penalties/'+alert.id,{rule:'LATE',reason:'核实有责'})
  await admin('/admin/penalties/'+alert.id,{rule:'LATE',reason:'重复核实'},409)
  assert.equal((await c('/users/me')).balance,balance-5)
  await c(p+'/submit-completion',{})
  await c(p+'/attachments/remove',{round:2,id:removed.id},409)
  await db.run('UPDATE orders SET updated=? WHERE id=?',Date.now()-90000000,id)
  await waitForAlerts(2)
  assert.equal((await a(p)).status,'WAIT_CONFIRM')
  assert.equal((await admin('/admin/alerts')).total,2)
  await a(p+'/confirm-completion',{})
  await a(p+'/evaluations',{rating:5})
  assert.equal((await c('/users/me')).balance,balance-2)
  const issue=await a(p+'/complaints',{type:'FALSE',description:'演示投诉',round:2})
  await put(admin,'/admin/complaints/'+issue.id+'/status',{status:'RESOLVED',result:'核实成立'})
  await admin('/admin/penalties/'+issue.id,{rule:'FRAUD',reason:'核实结果'})
  await admin('/admin/penalties/'+issue.id,{rule:'COMPLAINT',reason:'重复处罚'},409)
  await admin('/admin'+p+'/handle',{action:'reverse',reason:'撤销'})
  assert.equal((await c('/users/me')).balance,balance-25)
  assert.equal((await c(p)).pickup,'详细地点已隐藏')
  assert.equal((await a(p)).pickup,'仓库')
  const suspended=await create()
  await c(suspended+'/accept',{},403)
  const blocked=await c('/orders/recommendations')
  assert.equal(blocked.total,0)
  assert.match(blocked.blockedReason,/信用分/)
  console.log('PASS 地址版本、过期、超时去重、待确认保留、投诉扣分、冲回与停接')
  await put(b,'/preferences',{categoryId:1,campus:'主校区',area:'北区'})
  const s=await admin('/admin/settings')
  await put(admin,'/admin/settings',{...s,region:40},400)
  await put(admin,'/admin/settings',{...s,region:0,time:0,fresh:0,reward:0,preference:100,cap:1})
  const rec=await b('/orders/recommendations')
  assert.equal(rec.records[0].score,100)
  await b(suspended+'/accept',{})
  const another=await create()
  await b(another+'/accept',{},400)
  const reports=await admin('/admin/experiment')
  assert.equal(reports.find(r=>r.source==='recommend').accepts,1)
  for(const type of ['income','orders','users']){
    const r=await admin('/admin/export',{type})
    assert(r.rows.length&&r.rows.every(row=>row.length===r.header.length))
    assert(!JSON.stringify(r).includes('13800000004'))
  }
  console.log('PASS 偏好、权重、接单上限、曝光归因、三类导出脱敏')
  const {name}=await admin('/admin/backup',{})
  assert(existsSync(join(root,name)))
  assert((await db.one('SELECT length(bytes) n FROM images WHERE id=?',apply.image)).n>0)
  const quotaToken=(await anon('/auth/demo',{account:1})).token
  const recent=await db.one('SELECT COUNT(*) n FROM images WHERE owner=1 AND created>?',Date.now()-60000)
  for(let i=Number(recent.n);i<11;i++)await upload(a)
  const results=await Promise.all([0,1].map(()=>fetch(base+'/files/images',{
    method:'POST',headers:{authorization:'Bearer '+quotaToken,'content-type':'application/json'},body:JSON.stringify({data:pic})
  })))
  assert.deepEqual(results.map(r=>r.status).sort(),[200,429])
  await upload(b)
  console.log('PASS 每分钟按账号限制上传，最后一个名额并发请求只成功一次，其他账号不受影响')
  const next=random()
  await admin('/admin/password',{current:password,next})
  await admin('/admin/settings',undefined,401)
  await anon('/admin/auth/login',{username:'admin',password:next})
  assert.equal((await db.one('SELECT @@foreign_key_checks enabled')).enabled,1)
  console.log('PASS 私有图片、备份、改密注销和外键约束开启')
}
