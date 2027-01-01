// The caller owns a disposable MySQL instance. Never run the test suite on a configured campus database.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {join,resolve} from 'node:path'
import {createServer} from 'node:net'
import {readFileSync,mkdirSync,writeFileSync,existsSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {setTimeout as delay} from 'node:timers/promises'
import {endpoints} from '../database/design.mjs'
import {fixture,random} from './fixture.mjs'
import {acceptance} from './acceptance.mjs'
import {browser} from './browser.mjs'
import {regression} from './regression.mjs'
import {checkClientFlows,checkRelease} from './client-flows.mjs'

async function start(opts,lab,work){
  const reserve=createServer().listen(0,'127.0.0.1')
  await once(reserve,'listening')
  const port=reserve.address().port
  await new Promise(done=>reserve.close(done))
  const env={...process.env}
  for(const k in env)if(/^(MYSQL_|WX_|SPRING_|ADMIN_PASSWORD)/.test(k))delete env[k]
  Object.assign(env,{MYSQL_USER:opts.user,MYSQL_PASSWORD:opts.password,MYSQL_HOST:opts.host,
    MYSQL_PORT:String(opts.port),MYSQL_DEMO_DATABASE:opts.database,PORT:String(port)})
  const root=join(lab,opts.database)
  mkdirSync(join(root,'data'),{recursive:true})
  const passwordFile=join(root,'data','demo-admin.txt')
  if(!existsSync(passwordFile))writeFileSync(passwordFile,random(),{flag:'wx',mode:0o600})
  const password=readFileSync(passwordFile,'utf8').trim()
  const production=opts.database==='qinghe_release'
  if(production){
    Object.assign(env,{MYSQL_DATABASE:opts.database,MYSQL_DEMO_DATABASE:'qinghe_demo',ADMIN_PASSWORD:password,
      WX_APP_ID:'wx'+random().slice(0,16),WX_APP_SECRET:random()})
  }
  const jar=resolve((production&&process.env.CAMPUS_RELEASE_JAR)||process.env.CAMPUS_TEST_JAR||'backend/target/campus.jar')
  const java=env.JAVA_HOME?join(env.JAVA_HOME,'bin','java'):'java'
  const child=spawn(java,['-Dfile.encoding=UTF-8','-jar',jar,...(production?[]:['--demo']),'--campus.sweep-ms=500'],{env,cwd:root,stdio:['ignore','pipe','pipe'],windowsHide:true})
  const exit=once(child,'exit')
  let log='',db
  for(const stream of [child.stdout,child.stderr])stream.on('data',d=>{log=(log+d.toString()).slice(-18000)})
  const base='http://127.0.0.1:'+port+'/api'
  try{
    for(let n=0;n<240&&child.exitCode===null&&!log.includes('Started CampusApplication');n++)await delay(250)
    assert.equal(child.exitCode,null,'Java failed to start')
    assert(log.includes('Started CampusApplication'),'Spring Boot startup timeout')
    db=await fixture(opts)
    for(let n=0;n<120&&child.exitCode===null&&!log.includes('Java 后端已就绪');n++)await delay(250)
    assert(log.includes('Java 后端已就绪'),'初始化未完成')
    assert(await db.one('SELECT id FROM admins'))
    const cfg=await (await fetch(base+'/config')).json()
    assert.equal(cfg.data.backend,'spring-boot')
    assert.equal(cfg.data.database,'mysql')
    assert.equal(cfg.data.demo,!production)
    assert.equal(cfg.data.appId,production?env.WX_APP_ID:undefined)
    assert(!JSON.stringify(cfg).includes(env.WX_APP_SECRET||'WX_APP_SECRET'))
    await work({base,password,db,root})
  }catch(e){
    console.error(log.split('\n').filter(x=>/ERROR|Caused by:|Exception|WARN|Description:|must be|failed to/i.test(x)&&!/password|secret|token|identified|INSERT /i.test(x)).slice(-10).join('\n'))
    throw e
  }finally{
    await db?.close()
    if(child.exitCode===null)child.kill()
    await exit
  }
}

export async function javaChecks({opts,conn,schema,lab}){
  assert.equal(opts.database,'qinghe_test')
  assert.equal(opts.user,'qinghe_test')
  assert.notEqual(opts.port,3306)
  const seed=readFileSync(new URL('../database/mysql/04-demo-data.sql',import.meta.url),'utf8')
  await conn.query('CREATE DATABASE qinghe_demo CHARACTER SET utf8mb4')
  await conn.query('USE qinghe_demo')
  await conn.query(schema)
  await conn.query(seed)
  assert.equal((await conn.query(seed))[0].at(-1)[0].seed_result,'ROLLBACK')
  assert.equal((await conn.query('SELECT count(*) n FROM orders'))[0][0].n,15)
  // Two independent fixtures so the browser always starts with the untouched 15 orders.
  await conn.query('USE qinghe_test')
  assert.equal((await conn.query(seed))[0].at(-1)[0].seed_result,'ROLLBACK')
  assert.equal((await conn.query('SELECT count(*) n FROM users'))[0][0].n,0)
  const freshSeed=seed.replace("DATABASE() = 'qinghe_demo'","DATABASE() = 'qinghe_test'")
  await conn.query(freshSeed)
  if(!process.argv.includes('--browser-only')&&!process.argv.includes('--regression-only'))await start(opts,lab,async service=>{
    await acceptance(service)
    const {base,password,root}=service
    const api=async(path,token,body)=>{
      const r=await fetch(base+path,{method:body?'POST':'GET',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:body?JSON.stringify(body):undefined})
      const data=await r.json()
      assert.equal(r.status,200,path+' '+data.message)
      return data.data
    }
    const admin=(await api('/admin/auth/login','',{username:'admin',password})).token
    assert.equal((await api('/admin/reconciliation?result=issue',admin)).total,0)
    const saved=await api('/admin/backup',admin,{})
    const dump=readFileSync(join(root,'backups',saved.name),'utf8')
    await conn.query('CREATE DATABASE qinghe_restore CHARACTER SET utf8mb4')
    await conn.query('USE qinghe_restore')
    await conn.query(dump)
    assert.equal((await conn.query('SELECT count(*) n FROM sessions'))[0][0].n,0)
    // 恢复后的图片逐项对照原始字节，检查内嵌图片的备份完整性。
    const pictures="SELECT id,SHA2(bytes,256) digest FROM "
    const [original]=await conn.query(pictures+"qinghe_test.images ORDER BY id")
    const [restored]=await conn.query(pictures+"qinghe_restore.images ORDER BY id")
    assert(original.length>0)
    assert.deepEqual(restored,original)
    const [checked]=await conn.query(readFileSync(new URL('../database/mysql/02-order-check.sql',import.meta.url),'utf8'))
    assert(checked.length>15)
    assert.deepEqual(checked.filter(x=>x.issue),[])
    const doc=await (await fetch(new URL('/v3/api-docs',base))).json()
    const expected=endpoints().map(([method,path])=>method+" "+path.replace(/\{(\w+):[^}]+\}/g,"{$1}"))
    const actual=Object.entries(doc.paths).flatMap(([path,ops])=>Object.keys(ops).filter(m=>/^(get|put|post|patch|delete)$/.test(m)).map(m=>m.toUpperCase()+" "+path))
    assert.deepEqual(actual.sort(),expected.sort(),"Spring OpenAPI 与接口字典不一致")
    assert(doc.paths['/api/orders'].post)
    console.log('PASS Java 数据核验、备份、独立库恢复、OpenAPI',Object.keys(doc.paths).length,'paths')
  })
  if(!process.argv.includes('--browser-only')&&!process.argv.includes('--regression-only')){
    const [[before]]=await conn.query('SELECT count(*) n,max(id) lastId FROM qinghe_test.orders')
    await start(opts,lab,async ({base,password,db})=>{
      const after=await db.one('SELECT count(*) n,max(id) lastId FROM orders')
      assert.deepEqual(after,before)
      const login=await fetch(base+'/admin/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:'admin',password})})
      assert.equal(login.status,200)
      console.log('PASS Spring Boot 重启后订单和管理员保留，备份还原前后图片逐项一致')
    })
  }
  if(!process.argv.includes('--browser-only')){
    await conn.query('CREATE DATABASE qinghe_regression CHARACTER SET utf8mb4')
    await conn.query('USE qinghe_regression')
    await conn.query(schema)
    await conn.query(seed.replace("DATABASE() = 'qinghe_demo'","DATABASE() = 'qinghe_regression'"))
    await start({...opts,database:'qinghe_regression'},lab,regression)
    await conn.query('CREATE DATABASE qinghe_flows CHARACTER SET utf8mb4')
    await conn.query('USE qinghe_flows')
    await conn.query(schema)
    await conn.query(seed.replace("DATABASE() = 'qinghe_demo'","DATABASE() = 'qinghe_flows'"))
    await start({...opts,database:'qinghe_flows'},lab,checkClientFlows)
    await conn.query('CREATE DATABASE qinghe_release CHARACTER SET utf8mb4')
    await conn.query('USE qinghe_release')
    await conn.query(schema)
    await start({...opts,database:'qinghe_release'},lab,checkRelease)
  }
  if(process.argv.includes('--browser')||process.argv.includes('--browser-only')){
    await start({...opts,database:'qinghe_demo'},lab,browser)
  }
}
