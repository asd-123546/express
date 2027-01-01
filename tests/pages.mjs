import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const session=new Map([['token','demo']])
let respond,instance,destination
globalThis.wx={
  getStorageSync:k=>session.get(k),removeStorageSync:k=>session.delete(k),setStorageSync:(k,v)=>session.set(k,v),
  request:async o=>{
    const path=o.url.split('/api')[1]
    const result=await respond(path,o.data)
    o.success({statusCode:result?.code||200,data:result?.code?result:{code:0,data:result}})
  },
  showToast(){},showModal:o=>o.success({confirm:true}),
  switchTab:o=>{destination=o.url},navigateTo:o=>{destination=o.url},reLaunch:o=>{destination=o.url}
}
function load(name,params={}){
  const source=readFileSync('pages/'+name+'/'+name+'.js','utf8')
  Function('require','Page',source)(()=>require('../utils/lib.js'),p=>{instance=p})
  instance.setData=function(data){Object.assign(this.data,data)}
  instance.onLoad(params)
  return instance
}
const pause=()=>new Promise(resolve=>setImmediate(resolve))
const hall=load('hall')
let release
const response=(categoryId,pageNum=1)=>({records:[{id:categoryId,categoryId}],areas:[],pageNum,total:3})
respond=path=>path==='/categories'?[]:path.includes('categoryId=1')?new Promise(r=>{release=r}):response(2)
const filter=i=>hall.filter({currentTarget:{dataset:{key:'categoryId',value:i}},detail:{}})
const slow=filter(1)
await pause()
await filter(2)
release(response(1))
await slow
assert.deepEqual(hall.data.records.map(x=>x.categoryId),[2])
respond=path=>path==='/categories'?[]:path.includes('pageNum=2')?new Promise(r=>{release=r}):response(3)
const pagination=hall.more()
await pause()
await filter(3)
release(response(2,2))
await pagination
assert.deepEqual(hall.data.records.map(x=>x.categoryId),[3])
console.log('PASS 大厅请求乱序与切换后迟到的分页')
respond=path=>path==='/categories'?[]:{records:[],areas:[],pageNum:1,total:0,blockedReason:'认证审核中'}
hall.setData({rec:true})
await hall.refresh()
assert.equal(hall.data.empty,'认证审核中')
const detail=load('detail',{id:'12'})
respond=()=>({viewer:'VISITOR',extra:{},title:'测试',status:'PENDING'})
await detail.refresh()
respond=()=>({code:409,message:'已被接取'})
await detail.act({currentTarget:{dataset:{action:'accept',title:'确认'}}})
assert.equal(detail.data.o,null)
assert(detail.data.lost)
respond=()=>({code:403,message:'不可接取'})
await detail.refresh()
assert.equal(detail.data.o,null)
console.log('PASS 抢单失败及后续刷新清除旧操作')
const chat=load('chat',{id:12,round:1})
chat.setData({records:[{id:1}],open:true,content:'上一轮消息'})
respond=(_,body)=>{assert.equal(body.round,1);return {code:409,message:'换人'}}
await chat.send({currentTarget:{dataset:{}}})
assert.equal(chat.data.open,false)
assert.equal(chat.data.content,'')
assert.deepEqual(chat.data.records,[])
console.log('PASS 聊天换人后清空旧草稿和历史')
const lib=require('../utils/lib.js')
session.clear()
lib.nav('post?id=2')
assert.equal(destination,'/pages/login/login')
session.set('token','next')
lib.resume()
assert.equal(destination,'/pages/post/post')
const page=load('post')
let address={id:1,updated:1,isDefault:true,building:'一号楼',room:'',label:'宿舍',contact:'原联系人',phone:'13800000001',detail:'门口'}
respond=path=>path==='/categories'?[{id:1},{id:2}]:path.endsWith('addresses')?(address?[address]:[]):{id:2,phone:'13800000002'}
try{await page.onShow()}finally{page.onHide()}
assert.equal(page.data.cat.id,2)
assert.equal(page.data.destinationId,1)
page.setData({phone:'13800000003'})
address={...address,updated:2,building:'二号楼',contact:'新联系人',phone:'13800000004'}
await page.refresh()
assert.equal(page.data.destination,'二号楼 门口')
assert.equal(page.data.contact,'新联系人')
assert.equal(page.data.phone,'13800000003')
assert.equal(page.data.changed,true)
address=null
await page.refresh()
assert.equal(page.data.destinationId,null)
assert.equal(page.data.destination,'')
page.setData({title:'示例',code:'private'})
page.saveDraft()
assert(!session.get('qinghe.draft.2').includes('private'))
assert(!session.has('qinghe.draft.1'))
console.log('PASS 游客登录保留分类、地址同步和删除、手改电话保留、草稿隔离')
respond=path=>path==='/categories'?[{id:1}]:path.endsWith('addresses')?[]:{id:2,phone:'13800000002'}
await page.refresh()
await page.refresh()
assert(page.data.reselect&&!page.data.cat.id)
assert.equal(page.data.title,'示例')
const article=load('article',{id:3})
respond=()=>({id:3,category:'SYSTEM',content:'公告正文'})
await article.refresh()
assert.equal(article.data.selected.content,'公告正文')
respond=()=>({code:404,message:'公告已下线'})
await article.tick()
assert.equal(article.data.selected,null)
assert.match(article.data.error,/下线/)
const news=load('news',{tab:'1'})
news.setData({records:[{id:3}],pageNum:1,total:1})
respond=()=>({pageNum:1,total:0,records:[]})
await news.tick()
assert.deepEqual(news.data.records,[])
const home=load('home')
home.setData({guest:false,notices:[{id:3}],notice:{id:3}})
home.lastCheck=0
await home.tick()
assert.equal(home.data.notice,null)
const cacheFiles=new Set(['qinghe-preview.jpg','qinghe-avatar.png','user-picture.png'])
wx.env={USER_DATA_PATH:'/sandbox'}
wx.getFileSystemManager=()=>({
  readdirSync:()=>Array.from(cacheFiles),
  unlinkSync:p=>cacheFiles.delete(p.split('/').pop()),
  writeFileSync:p=>cacheFiles.add(p.split('/').pop())
})
const imageResponse=()=>({url:'data:image/png;base64,AA=='})
lib.clearImageCache()
assert.deepEqual([...cacheFiles],['user-picture.png'])
respond=imageResponse
const originalImage=await lib.imageSource(1,'avatar')
await lib.imageSource(2)
assert.equal(cacheFiles.size,3)
const profile=load('profile')
const seen=[]
respond=path=>{seen.push(path);return {id:2,nickname:'同学',canViewIncome:false}}
await profile.refresh()
assert.deepEqual(seen,['/users/me'])
assert.equal(profile.data.user.canViewIncome,false)
respond=()=>({code:503,message:'暂时不可用'})
await profile.logout()
assert(!session.has('token'))
assert.deepEqual([...cacheFiles],['user-picture.png'])
session.set('token','other-user')
respond=imageResponse
const newImage=await lib.imageSource(1,'avatar')
assert.notEqual(originalImage,newImage)
respond=()=>({code:401,message:'请重新登录'})
await assert.rejects(lib.api('/users/me'))
assert.deepEqual([...cacheFiles],['user-picture.png'])
assert(!session.has('token'))
console.log('PASS 退出失败、切换会话和 401 均清理应用自己的头像和凭证文件')
console.log('PASS 分类停用保留表单、撤回公告清空正文、非跑腿员跳过收入查询、退出失败清除本地会话')
session.clear()
const login=load('login')
respond=()=>({demo:true,backend:'spring-boot',database:'mysql'})
await login.refresh()
assert.equal(login.data.ready,true)
assert.equal(login.data.database,'MySQL')
respond=()=>({demo:true})
await login.refresh()
assert.equal(login.data.ready,false)
assert.match(login.data.error,/服务/)
console.log('PASS 推荐受限原因、MySQL 连接提示和服务配置异常')
