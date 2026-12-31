import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'
import {database,check,integer,hash,distribute} from './core.mjs'
import {registerUsers,authenticate,wechat} from './users.mjs'
import {registerOrders} from './orders.mjs'
import {registerAdmin} from './admin.mjs'
import {initialize} from './seed.mjs'

import {registerPlatform,makeBackup} from './platform.mjs'
import {initDemo,sweep} from './policy.mjs'
import {maintainImages,removeOrphans} from './storage.mjs'
const routes=[]
function route(method,path,handler,role='user'){
  routes.push({method,regex:new RegExp('^/api'+path.replace(':id','([0-9]+)')+'$'),handler,role})
}
registerUsers(route)
registerOrders(route)
registerAdmin(route)
registerPlatform(route)
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.png':'image/png','.svg':'image/svg+xml','.wxml':'text/plain','.wxss':'text/plain','.json':'application/json'}
async function serve(path,res,demo){
  if(path==='/')path=demo?'/preview/':'/admin/'
  if(path==='/admin'||path==='/preview')path+='/'
  if(path.endsWith('/'))path+='index.html'
  check(/^\/(admin|mini|preview)\/[a-zA-Z0-9_/-]+\.[a-z]+$/.test(path)&&types[extname(path)]&&(demo||path.startsWith('/admin/')),'页面不存在',404)
  // Only expose the resources required by the local preview. Project settings stay private.
  if(path.startsWith('/mini/')){
    path=path.slice(5)
    check(/^\/(?:app\.(?:wxss|json)|utils\/(?:lib|config)\.js|pages\/[a-z]+\/[a-z]+\.(?:js|json|wxml|wxss)|icons\/[a-zA-Z-]+\.png)$/.test(path),'页面不存在',404)
  }
  const bytes=await readFile(new URL('..'+path,import.meta.url)).catch(()=>null)
  check(bytes,'页面不存在',404)
  res.setHeader('Content-Type',types[extname(path)]+'; charset=utf-8')
  if(path.startsWith('/admin/'))res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'")
  res.end(bytes)
}
async function body(req,path){
  const chunks=[]
  let length=0
  for await(const part of req){
    length+=part.length
    check(length<=(path==='/api/files/images'?4200000:64000),'请求内容过大',413)
    chunks.push(part)
  }
  if(!length)return {}
  check(req.headers['content-type']?.startsWith('application/json'),'需要 JSON 格式',415)
  let result
  try{result=JSON.parse(Buffer.concat(chunks))}catch{check(false,'请求格式有误')}
  check(result&&typeof result==='object'&&!Array.isArray(result))
  return result
}
export async function application(config){
  const db=config.mysql?await (await import('./mysql.mjs')).mysqlDatabase(config.mysql):database(config.file)
  config.dummyHash=hash('unavailable')
  try{
    await db.transaction(async tx=>{
      await initialize(tx,config)
      await initDemo(tx,config)
      await maintainImages(tx)
      await sweep(tx,Date.now())
    })
    await db.read(removeOrphans)
  }catch(err){await db.close();throw err}
  let cleanup=Date.now()
  const failures=new Map()
  const timer=setInterval(async()=>{
    try{
      const now=Date.now()
      await db.transaction(async tx=>{await distribute(tx,now);await sweep(tx,now)})
      if(now-cleanup>3600000){await db.transaction(maintainImages);await db.read(removeOrphans);cleanup=now}
    }catch(e){console.warn('定时任务稍后重试',e.name)}
    for(const [key,value] of failures)if(value.until<Date.now())failures.delete(key)
  },30000).unref()
  const server=createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('X-Frame-Options','DENY')
    const send=(code,message,data=null)=>{
      res.writeHead(code||200,{'Content-Type':'application/json; charset=utf-8'})
      res.end(JSON.stringify({code,message,data,timestamp:Date.now()}))
    }
    let key,ctx
    try{
      if(config.demo)check(/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(req.headers.host),'演示模式仅限本机访问',403)
      const url=new URL(req.url,'http://localhost'),path=url.pathname,method=req.method
      if(!path.startsWith('/api/'))return await serve(path,res,config.demo)
      if(path==='/api/config'&&method==='GET')return send(0,'成功',{demo:!!config.demo,database:db.dialect})
      const r=routes.find(x=>x.method===method&&x.regex.test(path))
      check(r,'接口不存在',404)
      const id=r.regex.exec(path)[1]
      const token=req.headers.authorization?.match(/^Bearer ([0-9a-f]{64})$/)?.[1]||''
      const b=await body(req,path),q=Object.fromEntries(url.searchParams)
      ctx={db,b,q,config,token,method,id:id?integer(id):undefined}
      if(path==='/api/admin/auth/login'){
        key=req.socket.remoteAddress
        const record=failures.get(key)
        check(!record||record.until<Date.now()||record.n<6,'登录失败次数过多，请 5 分钟后重试',429)
      }
      if(path==='/api/auth/wechat-login'){
        check(!config.demo,'演示环境仅允许本机演示账号登录',403)
        ctx.openid=await wechat(b.code,config)
      }
      ctx.now=Date.now()
      if(path!=='/api/admin/reconciliation'&&(path.includes('/orders')||path.startsWith('/api/admin/')||path.includes('/notifications')))await db.transaction(tx=>sweep(tx,ctx.now))
      const invoke=async tx=>{
        ctx.db=tx
        if(r.role!=='public')Object.assign(ctx,await authenticate(tx,token,ctx.now,r.role))
        if(path.includes('/notifications'))await distribute(tx,ctx.now)
        return r.handler(ctx)
      }
      const write=path==='/api/orders'||path==='/api/orders/recommendations'||method!=='GET'||path.includes('/notifications')||path.includes('/files/')||path.includes('/admin/complaints/')
      const result=await (write&&r.handler!==makeBackup?db.transaction(invoke):db.read(invoke))
      if(key)failures.delete(key)
      send(0,'成功',result)
    }catch(e){
      if(key&&[400,401].includes(e.status)){
        const entry=failures.get(key)
        failures.set(key,{n:(entry?.until>Date.now()?entry.n:0)+1,until:Date.now()+300000})
      }
      if(!e.status)console.error(config.mysql?e.code||e.name:e)
      if(e.status===403&&!config.quiet)console.warn('拒绝访问',ctx?.uid,req.method,req.url.split('?')[0].slice(0,100))
      send(e.status||500,e.status?e.message:'系统繁忙，请稍后重试')
    }
  })
  server.on('close',()=>{clearInterval(timer);db.close().catch(e=>console.warn('关闭连接失败',e.name))})
  return {server,db}
}
