import {spawn} from 'node:child_process'
import {writeFileSync,readFileSync,existsSync,mkdirSync,mkdtempDisposableSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {once} from 'node:events'
import assert from 'node:assert/strict'
export async function browser(service){
const {password,db}=service
const executable=[process.env.CHROME_PATH,'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium','/usr/bin/google-chrome'].find(x=>x&&existsSync(x))
assert(executable,'请设置 CHROME_PATH 为浏览器可执行文件路径')
mkdirSync('.qa',{recursive:true})
const base=service.base.slice(0,-4)
const {one}=db
const temp=mkdtempDisposableSync(join(tmpdir(),'qinghe-ui-'))
const profile=temp.path
const chrome=spawn(executable,['--headless=new','--no-first-run','--disable-gpu','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'--window-size=1360,960','about:blank'],{windowsHide:true,stdio:'ignore'})
const closed=once(chrome,'close')
const sleep=t=>new Promise(r=>setTimeout(r,t))
const errors=[]
let socket
try{
 for(let i=0;i<100&&!existsSync(profile+'/DevToolsActivePort');i++)await sleep(100)
 const port=readFileSync(profile+'/DevToolsActivePort','utf8').split('\n')[0].trim()
 const list=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()
 socket=new WebSocket(list.find(x=>x.type==='page').webSocketDebuggerUrl)
 await once(socket,'open')
 const calls=new Map()
 let serial=0
 socket.onmessage=({data})=>{
   const x=JSON.parse(data)
   if(x.id&&calls.has(x.id))calls.get(x.id)(x.result)
   if(x.method==='Runtime.exceptionThrown')errors.push(x.params.exceptionDetails.exception?.description||'exception')
   if(x.method==='Runtime.consoleAPICalled'&&x.params.type==='error')errors.push(JSON.stringify(x.params.args))
 }
 const send=(method,params={})=>new Promise(r=>{const id=++serial;calls.set(id,r);socket.send(JSON.stringify({id,method,params}))})
 const js=async expression=>{
  const x=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true})
  if(x.exceptionDetails)throw Error(x.exceptionDetails.exception.description)
  return x.result.value
 }
 const shot=async name=>writeFileSync('.qa/'+name+'.png',Buffer.from((await send('Page.captureScreenshot')).data,'base64'))
 const content=()=>js('document.body.innerText')
 // 登录跳转和后台查询需要等待网络。只重试定位，避免重复点击提交按钮。
 const until=async (ready,description)=>{
   const end=Date.now()+6000
   do{if(await ready())return;await sleep(80)}while(Date.now()<end)
   console.log(await content(),errors)
   await shot('error')
   throw Error('页面缺少 '+description)
 }
 const check=t=>until(async()=>(await content()).includes(t),t)
 const click=async t=>{
   await until(()=>js(`(()=>{
     if(typeof current!=='undefined'&&(current?.data?.loading||current?.busy))return false
     const el=Array.from(document.querySelectorAll('button,[data-tap],a,[data-action]')).find(x=>!x.disabled&&x.textContent.trim().includes(${JSON.stringify(t)})&&x.getClientRects().length)
     if(!el)return false
     el.click()
     return true
   })()`),t)
   await sleep(280)
 }
 const open=async path=>{await send('Page.navigate',{url:base+path});await sleep(850)}
 await send('Runtime.enable')
 {
  await open('/')
  await check('任务示例')
  await click('代买商品')
  await check('林小满')
  await click('林小满')
  await check('购物预算')
  await js("sessionStorage.clear();openPage('/pages/home/home','reset')")
  await sleep(400)
  await click('登录')
  await check('林小满')
  await click('林小满')
  await check('为你推荐')
  await shot('home')
  await js('window.confirm=()=>true')
  await click('代取快递')
  await check('取件码或运单号')
  await js(`[...document.querySelectorAll('input,textarea')].forEach((el,i)=>{if(!el.value&&!['date','time'].includes(el.type)){el.value=['标题快递','易碎物品','顺丰','32-11','北门'][i]||'5';el.dispatchEvent(new Event('input'))}})`)
  await shot('post')
  await click('确认发布')
  await check('取消订单')
  const id=await js('current.data.o.id')
  const goto=async n=>{const [key,args]=n.split('?');await js("openPage('/pages/"+key+"/"+key+(args?'?'+args:'')+"','reset')");await sleep(220)}
  const login=async n=>{await js("sessionStorage.clear()");await goto('login');await click(n)}
  await login('陈一舟')
  await goto('hall')
  await check('标题快递')
  await click('标题快递')
  await click('我要接单')
  await check('开始执行')
  await click('开始执行')
  await check('已送达')
  await shot('detail')
  await js("wx.chooseMedia=o=>o.success({tempFiles:[{tempFilePath:new File([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='),x=>x.charCodeAt(0))],'proof.png',{type:'image/png'}),size:68}]})")
  await click('＋ 取件凭证')
  await click('＋ 交付凭证')
  await click('已送达，提交完成')
  await check('待确认')
  await login('林小满')
  await goto('detail?id='+id)
  await click('确认完成')
  await click('提交评价')
  await check('服务评价')
  await click('投诉或反馈')
  await js("const report=document.querySelector('textarea');report.value='请核实交付记录';report.dispatchEvent(new Event('input'))")
  await click('提交反馈')
  await check('待处理')
  for(const [p,name] of Object.entries({profile:'我的投诉',address:'编辑',income:'累计',news:'通知',cases:'我的投诉',edit:'头像',mine:'我发布的',hall:'任务'})){
    await goto(p)
    await check(name)
  }
  await js("current.filter({currentTarget:{dataset:{key:'categoryId',value:1}},detail:{}});current.filter({currentTarget:{dataset:{key:'categoryId',value:2}},detail:{}})")
  await sleep(360)
  assert(await js("current.data.records.length>0 && current.data.records.every(x=>x.categoryId===2)"))
  await goto('hall?rec=1')
  await until(()=>js("!!document.querySelector('[data-tap=expand]')"),'推荐分项')
  await js("document.querySelector('[data-tap=expand]').click()")
  await sleep(150)
  await check('新鲜度')
  await goto('prefs')
  await check('保存偏好')
  await goto('credit')
  await check('计分规则')
  await login('周新雨')
  await goto('runner')
  await check('上传校园身份证明')
  await js("current.setData({realName:'周新雨',student:'TEST2026',college:'测试学院'})")
  await click('上传校园身份证明')
  await click('提交申请')
  await check('等待审核')
  console.log('browser student journey OK')
 }
 {
  await open('/admin/')
  await js("window.confirm=()=>true;document.querySelector('[name=username]').value='admin';document.querySelector('[name=password]').value='"+password+"';document.querySelector('form').requestSubmit()")
  await sleep(700)
  await check('订单趋势')
  await shot('admin')
  for(const t of ['用户管理','订单管理','分类管理','投诉处理','校园公告','操作日志']){
    await click(t);await check(t)
    if(t==='订单管理'){await shot('orders');await click('详情');await check('订单详情');await js("document.querySelector('dialog').close()")}
    if(t==='投诉处理'){
      await click('详情')
      await check('请核实交付记录')
      await js("document.querySelector('[name=reason]').value='核实反馈';document.querySelector('[data-form=review]').requestSubmit()")
      await sleep(300)
      await check('交付凭证')
      await js("{const caseForm=document.querySelector('[data-form=case]');caseForm.elements.status.value='RESOLVED';caseForm.elements.result.value='记录已核实';caseForm.requestSubmit()}")
      await sleep(320)
      assert.equal((await one('SELECT status FROM complaints')).status,'RESOLVED')
    }
    if(t==='校园公告'){
      await click('新建公告')
      await js("const notice=document.querySelector('[data-form=announcement]');notice.elements.title.value='浏览器联调公告';notice.elements.content.value='这是联调内容';notice.requestSubmit()")
      await sleep(300)
      await check('浏览器联调公告')
      await js("document.querySelector('button[data-action=publish]').click()")
      await sleep(350)
      assert.equal((await one("SELECT status FROM announcements WHERE title='浏览器联调公告'")).status,'PUBLISHED')
    }
  }
  for(const [section,label] of Object.entries({applications:'核验材料',alerts:'提醒时间',credits:'余额',appeals:'申诉说明',evaluations:'评价内容',experiment:'接单表现',settings:'生成完整备份',reconciliation:'核验结果'})){
    await js("location.hash='"+section+"'")
    await sleep(300)
    await check(label)
    if(section==='reconciliation'){
      await check('MySQL')
      await check('一致')
      await shot('reconciliation')
    }
    if(section==='applications'){
      await click('核验材料')
      await check('TEST2026')
      await js("const verdict=document.querySelector('[data-form=verify]');verdict.elements.reason.value='测试核实';verdict.requestSubmit()")
      await sleep(350)
      assert.equal((await one("SELECT status FROM applications WHERE student='TEST2026' ORDER BY id DESC LIMIT 1")).status,'APPROVED')
    }
    if(section==='settings'){
      await js("document.querySelector('#toast').hidden=true")
      await shot('settings')
      await js("{const fields=document.querySelector('form[data-form=settings]').elements;fields.region.value=31;fields.cap.value=2}")
      await click('填入 V1.2 默认权重')
      assert.deepEqual(await js("['region','preference','time','reward','fresh','cap'].map(k=>Number(document.querySelector('form[data-form=settings]').elements[k].value))"),[30,25,20,15,10,2])
    }
  }
  console.log('browser admin OK')
  await open('/')
  await js("sessionStorage.removeItem('token');openPage('/pages/login/login','reset')")
  await sleep(300)
  await click('林小满')
  await click('校园公告')
  await check('浏览器联调公告')
  await click('浏览器联调公告')
  await check('有效期')
  await js("openPage('/pages/news/news','reset')")
  await sleep(400)
  await click('投诉已处理')
  await check('通知详情')
  await click('查看处理进度')
  await check('投诉进度')
  await check('记录已核实')
  await check('反馈已提交')
  await shot('case-progress')
  await click('全部反馈')
  await check('我的投诉')
  console.log('PASS 公告详情、通知已读、反馈定位、投诉进度和返回列表')
 }
 console.log(errors)
 assert.equal(errors.length,0)
 await send('Browser.close')
}finally{
 socket?.close()
 if(chrome.exitCode===null)chrome.kill()
 await closed
 for(let i=0;i<10;i++){
   try{temp.remove();break}catch(e){if(i===9)throw e;await sleep(300)}
 }
}
}
