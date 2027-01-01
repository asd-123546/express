// 在 tests/java.mjs 的临时 MySQL 里运行真实小程序页面，模拟微信侧生命周期、响应丢失与定时器。
import {strict as assert} from 'node:assert'
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
import {random} from './fixture.mjs'
const require=createRequire(import.meta.url)

function load(name,params={}){
  let page
  const source=readFileSync(new URL('../pages/'+name+'/'+name+'.js',import.meta.url),'utf8')
  new Function('require','Page',source)(path=>require('../utils/'+path.split('/').pop()+'.js'),p=>{page=p})
  page.setData=function(patch){Object.assign(this.data,patch)}
  page.onLoad(params)
  return page
}
const input=(key,value)=>({currentTarget:{dataset:{key}},detail:{value}})

export async function checkClientFlows({base,db,password}){
  assert.notEqual(new URL(base).port,'8787')
  assert.equal((await db.one('SELECT DATABASE() db')).db,'qinghe_flows')
  const api=token=>async(path,data,method=data?'POST':'GET')=>{
    const r=await fetch(base+path,{method,headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(data)})
    const body=await r.json()
    assert.equal(r.status,200,path+' '+body.message)
    return body.data
  }
  const anon=api('')
  const token=(await anon('/auth/demo',{account:1})).token
  const second=(await anon('/auth/demo',{account:2})).token
  const a=api(token),b=api(second)
  const admin=api((await anon('/admin/auth/login',{username:'admin',password})).token)
  const storage=new Map([['token',token]]),responses=[],ids=[]
  let drop=true,confirmed=true,badge,destination
  const prior=globalThis.wx
  globalThis.wx={
    getStorageSync:k=>storage.get(k),setStorageSync:(k,v)=>storage.set(k,v),removeStorageSync:k=>storage.delete(k),
    showToast(){},setTabBarBadge:o=>{badge=Number(o.text)},removeTabBarBadge:()=>{badge=0},
    showModal:o=>o.success({confirm:confirmed}),navigateTo:o=>{destination=o.url},
    request:async o=>{
      const path=o.url.split('/api')[1]
      try{
        const r=await fetch(base+path,{method:o.method,headers:{...o.header,'content-type':'application/json'},body:o.method==='GET'?undefined:JSON.stringify(o.data)})
        const body=await r.json()
        if(path==='/orders'&&o.method==='POST'){
          responses.push(r.status)
          ids.push(o.data.requestId)
          if(drop&&r.status===200){drop=false;return o.fail({errMsg:'模拟响应丢失'})}
        }
        o.success({statusCode:r.status,data:body})
      }catch(e){o.fail(e)}
    }
  }
  try{
    const page=load('post',{id:'1'})
    const fill=title=>page.setData({title,description:'教材',code:'T3456',contact:'测试同学',phone:'13800000001',pickup:'北门驿站',destination:'教学楼'})
    await page.refresh()
    fill('复核取件')
    await page.submit()
    assert(page.data.uncertain)
    assert.equal(storage.get(page.pendingKey),ids[0])
    await page.submit()
    const first=await db.one("SELECT id FROM orders WHERE title='复核取件'")
    assert.equal(destination,'/pages/detail/detail?id='+first.id)
    assert(!storage.has(page.pendingKey))
    await page.refresh()
    fill('另一笔取件')
    await page.submit()
    assert.deepEqual(responses,[200,409,200])
    assert.equal(ids[0],ids[1])
    assert.notEqual(ids[1],ids[2])
    assert.equal((await db.one("SELECT count(*) n FROM orders WHERE title IN ('复核取件','另一笔取件')")).n,2)
    // 未核对前编辑内容，取消不会产生第二笔，确认后才使用新编号。
    await page.refresh()
    drop=true
    fill('不确定的订单')
    await page.submit()
    confirmed=false
    page.input(input('title','确认后另发'))
    await page.submit()
    assert.equal((await db.one("SELECT count(*) n FROM orders WHERE title='确认后另发'")).n,0)
    confirmed=true
    await page.submit()
    assert.equal((await db.one("SELECT count(*) n FROM orders WHERE title='确认后另发'")).n,1)
    console.log('PASS 发单响应丢失后返回原订单，修改内容需确认，新单使用新编号')
    const note=load('news')
    await note.refresh()
    const original=note.data.count
    const fresh={categoryId:1,requestId:random(),title:'验证接单通知',description:'材料',extra:{code:'T3456'},contact:'测试同学',phone:'13800000001',pickup:'北门驿站',destination:'教学楼'}
    await a('/orders',fresh)
    await note.tick()
    const actual=(await a('/users/me/notifications/unread-count')).count
    assert.equal(actual,original+1)
    assert.equal(note.data.count,actual)
    assert.equal(badge,actual)
    const latest=note.data.records[0]
    await a('/users/me/notifications/'+latest.id+'/read',{},'PUT')
    note.setData({pageNum:2})
    await note.tick()
    assert.equal(note.data.pageNum,2)
    assert(note.data.newer)
    assert.equal(note.data.count,original)
    assert.equal(badge,original)
    await note.showLatest()
    assert.equal(note.data.pageNum,1)
    assert(note.data.records[0].readAt)
    console.log('PASS 新通知与已读变动同步角标、消息页及历史翻页')
    const income=load('income')
    await income.refresh()
    const before=income.data.records.length
    assert(before>0)
    await income.filterDate(input('from','2027-01-02'))
    await income.filterDate(input('to','2027-01-01'))
    assert.match(income.data.error,/日期/)
    assert.equal(income.data.records.length,0)
    assert.equal(income.data.hasMore,false)
    await income.filterDate(input('from','2027-01-01'))
    assert.equal(income.data.error,'')
    await income.clearDate()
    assert.equal(income.data.records.length,before)
    console.log('PASS 账单日期逆序清空旧结果，同日可选，重置后明细恢复')
    for(let k=0;k<16;k++)await a('/orders',{...fresh,requestId:random(),title:'检索教材'+k})
    await a('/orders',{...fresh,requestId:random(),title:'代送物品'})
    storage.set('token',second)
    const hall=load('hall')
    await hall.refresh()
    hall.input(input('keyword','检索教材'))
    await hall.more()
    const getIds=async keyword=>(await b('/orders?pageSize=100&keyword='+encodeURIComponent(keyword))).records.map(x=>x.id)
    assert.deepEqual(hall.data.records.map(x=>x.id),(await getIds('')).slice(0,30))
    await hall.search()
    assert.equal(hall.data.pageNum,1)
    await hall.more()
    assert.equal(hall.data.records.length,16)
    assert.deepEqual(hall.data.records.map(x=>x.id),await getIds('检索教材'))
    await hall.search(input('keyword',''))
    assert.deepEqual(hall.data.records.map(x=>x.id),(await getIds('')).slice(0,15))
    console.log('PASS 大厅混合搜索与分页逐条核对 16 个订单编号，顺序和集合都一致')
    await b('/preferences',{categoryId:2,campus:'',area:''},'PUT')
    await admin('/admin/categories/2/status',{enabled:false},'PUT')
    const prefs=load('prefs')
    await prefs.refresh()
    assert(prefs.data.inactive)
    assert.equal(prefs.data.index,0)
    assert.equal((await db.one('SELECT categoryId FROM preferences WHERE id=2')).categoryId,2)
    const row=async()=> (await b('/orders/recommendations?categoryId=1')).records[0]
    const initial=await row()
    assert(!initial.reasons.includes('偏好类型'))
    await prefs.submit()
    const after=await row()
    assert.equal(initial.id,after.id)
    assert.equal(initial.factors.preference,after.factors.preference)
    console.log('PASS 停用分类后自动按历史评分，保存前后同一订单类型分一致',after.factors.preference)
  }finally{globalThis.wx=prior}
}

export async function checkRelease({base,db,password}){
  assert.notEqual(new URL(base).port,'8787')
  assert.equal((await db.one('SELECT DATABASE() db')).db,'qinghe_release')
  assert.equal((await db.one('SELECT count(*) n FROM users')).n,0)
  assert.equal((await db.one('SELECT count(*) n FROM orders')).n,0)
  assert.equal((await db.one('SELECT count(*) n FROM categories')).n,3)
  const post=(path,data)=>fetch(base+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)})
  assert.equal((await post('/auth/demo',{account:1})).status,404)
  assert.equal((await post('/auth/wechat-login',{})).status,400)
  assert.equal((await post('/admin/auth/login',{username:'admin',password})).status,200)
  for(const path of ['/preview/','/mini/app.json','/v3/api-docs','/swagger-ui/index.html']){
    assert.equal((await fetch(new URL(path,base))).status,404,path)
  }
  assert.equal((await fetch(new URL('/admin/',base))).status,200)
  console.log('PASS 正式模式独立空库无样例数据，管理登录正常，演示身份、网页预览、Swagger 已关闭')
}
