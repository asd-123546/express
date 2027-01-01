// No .env.mysql access. Only a public origin and a public AppID enter the client.
import {readFileSync,readdirSync,mkdirSync,mkdtempSync,writeFileSync,lstatSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {isIP} from 'node:net'
import {Script} from 'node:vm'
import {parseArgs} from 'node:util'
const root=join(import.meta.dirname,'..')
const read=path=>{
  const file=join(root,path)
  if(!lstatSync(file).isFile())throw Error('文件无效 '+path)
  return readFileSync(file)
}
const json=path=>JSON.parse(read(path).toString().replace(/^\uFEFF/,''))
const encode=obj=>JSON.stringify(obj,null,2)+'\n'

export function settings(origin,appId){
  if(!origin)throw Error('尚未设置 WX_PUBLIC_ORIGIN。请准备可用的 HTTPS 后端域名后再构建。')
  if(!/^https:\/\/[a-z0-9.-]+\/?$/i.test(origin))throw Error('请填写 HTTPS 域名，不带端口、路径、参数或 /api')
  let url
  try{url=new URL(origin)}catch{throw Error('服务域名格式错误')}
  const host=url.hostname
  if(isIP(host)||host.length>253||!host.includes('.')||
    host.split('.').some(label=>!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))||
    /(^|\.)(localhost|local|test|example|invalid|internal|lan|example\.(org|com|net))$/.test(host))
    throw Error('需要可访问的正式域名，请勿使用 IP、本机或示例域名')
  if(!/^wx[0-9a-f]{16}$/i.test(appId)||!appId.startsWith('wx')||/^wx0+$/.test(appId))
    throw Error('请配置正式小程序 WX_APP_ID 或在本机项目中填写 AppID')
  return {appId,baseURL:url.origin+'/api'}
}

export function prepare(origin,appId){
  const config=settings(origin,appId)
  const app=json('app.json')
  const paths=['app.js','app.json','app.wxss','sitemap.json','utils/lib.js']
  for(const page of app.pages){
    if(!/^pages\/\w+\/\w+$/.test(page))throw Error('页面路径异常')
    for(const ext of ['.js','.json','.wxml','.wxss'])paths.push(page+ext)
  }
  for(const icon of readdirSync(join(root,'icons'))){
    if(/^[\w-]+\.png$/.test(icon))paths.push('icons/'+icon)
  }
  const files=new Map()
  for(const path of paths){
    const bytes=read(path)
    if(path.endsWith('.png'))files.set(path,bytes)
    else files.set(path,bytes.toString().replace(/<!-- DEMO-BEGIN -->[\s\S]*?<!-- DEMO-END -->/g,''))
  }
  for(const tab of app.tabBar.list){
    if(!app.pages.includes(tab.pagePath)||!files.has(tab.iconPath)||!files.has(tab.selectedIconPath))throw Error('tabBar 配置异常')
  }
  files.set('utils/config.js','module.exports = '+encode(config))
  files.set('project.config.json',encode({
    appid:config.appId,projectname:'qinghe-release',compileType:'miniprogram',miniprogramRoot:'./',
    setting:{urlCheck:true,es6:true,enhance:true,postcss:true,minified:true,minifyWXML:true,minifyWXSS:true}
  }))
  for(const [path,value] of files){
    if(typeof value!=='string')continue
    if(/127\.0\.0\.1|localhost|http:\/\/|ws:\/\/|\/auth\/demo|demo\.cmd|演示身份|DEMO-BEGIN|WX_APP_SECRET|MYSQL_PASSWORD|ADMIN_PASSWORD/i.test(value))
      throw Error('发现开发配置或敏感字段 '+path)
    if(path.endsWith('.json'))JSON.parse(value)
    if(path.endsWith('.js'))new Script(value,{filename:path})
  }
  return {config,files,pages:app.pages.length}
}

export async function online(config,request=fetch){
  const res=await request(config.baseURL+'/config',{signal:AbortSignal.timeout(8000),redirect:'error'})
  if(!res.ok)throw Error('正式服务不可用 HTTP '+res.status)
  const {code,data}=await res.json()
  if(code!==0||data?.demo!==false||data.backend!=='spring-boot'||data.database!=='mysql'||data.appId!==config.appId)
    throw Error('服务类型、正式环境或 AppID 不匹配')
}

export function writeProject(files,parent){
  mkdirSync(parent,{recursive:true})
  const out=mkdtempSync(join(parent,'wechat-'))
  for(const [path,bytes] of files){
    const file=join(out,path)
    mkdirSync(dirname(file),{recursive:true})
    writeFileSync(file,bytes,{flag:'wx'})
  }
  return out
}

if(import.meta.main){
  try{
    const {values}=parseArgs({options:{origin:{type:'string'},online:{type:'boolean'},build:{type:'boolean'},check:{type:'boolean'}}})
    const {config,files,pages}=prepare(values.origin||process.env.WX_PUBLIC_ORIGIN,process.env.WX_APP_ID||json('project.config.json').appid)
    console.log('PASS 本地检查通过，'+pages+' 个页面，'+files.size+' 个文件。')
    if(values.online){
      await online(config)
      console.log('PASS HTTPS 正式服务、环境、AppID 一致。请继续真机验收。')
    }else console.log('未联网核验。提交前请运行 npm run wechat:online。')
    if(values.build)console.log('请用微信开发者工具导入独立目录 '+writeProject(files,join(root,'backend','target','wechat')))
  }catch(e){
    console.error('上线检查未通过。'+e.message)
    process.exitCode=1
  }
}
