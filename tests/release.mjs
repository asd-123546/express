import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {mkdtempDisposableSync,readFileSync,existsSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import {createRequire} from 'node:module'
import {settings,prepare,online,writeProject} from '../scripts/wechat-release.mjs'

const appId='wx'+randomBytes(8).toString('hex')
// Fixtures only. No DNS lookup or connection to a public site.
const origin='https://qa-'+randomBytes(8).toString('hex')+'.cn'
for(const url of ['', 'http://demo.cn','https://127.0.0.1','https://127.1','https://localhost','https://api.example.org',
  origin+':8787',origin+'/api',origin+'?x',origin+'#x','https://demo@abc.cn','https://test.local']){
  assert.throws(()=>settings(url,appId))
}
assert.throws(()=>settings(origin,'touristappid'))
if(process.env.CAMPUS_RELEASE_JAR){
  const classes=resolve(process.env.CAMPUS_RELEASE_JAR,'..','classes')
  assert.deepEqual(readdirSync(join(classes,'web')),['admin'])
  assert.deepEqual(readdirSync(join(classes,'sql')).sort(),['01-schema.sql','02-order-check.sql','03-check.sql'])
  assert(existsSync(join(classes,'com/qinghe/campus/ImageSanitizer.class')))
  console.log('PASS 正式中间目录仅含管理端和三份业务 SQL')
}
const local=readFileSync('utils/config.js','utf8')
const project=readFileSync('project.config.json','utf8')
const idea=readFileSync('backend/.run/Qinghe.run.xml','utf8')
assert(idea.includes('com.qinghe.campus.CampusApplication')&&idea.includes('--demo --server.port=8787'))
assert(!/PASSWORD|APP_SECRET/.test(idea))
for(const envVersion of ['trial','release']){
  const mod={}
  Function('module','wx',local)(mod,{getAccountInfoSync:()=>({miniProgram:{envVersion}})})
  assert.equal(mod.exports.baseURL,'')
}
const {files,config,pages}=prepare(origin,appId)
assert.equal(pages,17)
assert.equal(config.baseURL,origin+'/api')
assert.equal(JSON.parse(files.get('project.config.json')).setting.urlCheck,true)
for(const [name,data] of files){
  assert(/^(?:app\.(js|json|wxss)|sitemap\.json|project\.config\.json|icons\/[\w-]+\.png|utils\/(config|lib)\.js|pages\/\w+\/\w+\.(js|json|wxml|wxss))$/.test(name),name)
  if(typeof data==='string')assert(!/林小满|周新雨|演示|\/auth\/demo|127\.0\.0\.1/.test(data),name)
}
const backend={demo:false,database:'mysql',backend:'spring-boot',appId}
const reply=change=>async(url,opts)=>{
  assert.equal(url,origin+'/api/config')
  assert.equal(opts.redirect,'error')
  return Response.json({code:0,data:{...backend,...change}})
}
await online(config,reply({}))
for(const bad of [{demo:true},{appId:'wrong'},{database:'other'},{backend:'other'}])await assert.rejects(online(config,reply(bad)))
await assert.rejects(online(config,async()=>new Response(null,{status:503})))

using lab=mkdtempDisposableSync(join(tmpdir(),'qinghe-wechat-'))
const out=writeProject(files,lab.path)
assert.equal(local,readFileSync('utils/config.js','utf8'))
assert.equal(project,readFileSync('project.config.json','utf8'))
const require=createRequire(join(out,'app.js'))
let page,server={...backend,demo:true},chosen=false,loggedIn=false
const calls=[]
globalThis.wx={
  getStorageSync(){},setStorageSync(k,t){loggedIn=k==='token'&&t==='ok'},
  switchTab(){},showToast(){},login:opts=>opts.success({code:'single-use'}),
  requirePrivacyAuthorize:opts=>opts.fail({}),chooseMedia(){chosen=true},
  request(opts){
    const route=opts.url.slice(config.baseURL.length)
    assert(opts.url.startsWith(config.baseURL+'/'))
    calls.push(route)
    const data=route==='/config'?server:{token:'ok'}
    opts.success({statusCode:200,data:{code:0,data}})
  }
}
globalThis.Page=p=>{page=p}
require('./pages/login/login.js')
page.setData=data=>Object.assign(page.data,data)
page.onLoad({})
await page.refresh()
assert(!page.data.ready)
server=backend
await page.refresh()
assert(page.data.ready&&!page.data.demo&&!page.data.accounts.length)
await page.login({currentTarget:{dataset:{account:1}}})
assert(loggedIn)
assert.deepEqual(calls,['/config','/config','/auth/wechat-login'])
await assert.rejects(require('./utils/lib.js').upload(),/未同意/)
assert(!chosen)
console.log('PASS IDEA 启动配置、正式包文件范围、域名与 AppID 校验、模拟微信登录及拒绝授权不上传')
if(process.env.WECHAT_DEVTOOLS){
  execFileSync('powershell.exe',['-NoProfile','-File',resolve('scripts/check-mini.ps1'),'-ProjectRoot',out,'-DevTools',process.env.WECHAT_DEVTOOLS],{windowsHide:true,stdio:'inherit'})
}else console.log('SKIP 未指定 WECHAT_DEVTOOLS，跳过正式包原生编译')
