// 本机演示适配器。只加载项目随附的静态 WXML 和脚本，业务数据通过文本节点写入。
const screenEl=document.querySelector('#screen'),toast=document.querySelector('#toast')
const files={},modules={},stack=[],expressions=new Map()
let badgeText='',current,timer,Page,renderQueued=false,manifest
const textFile=async path=>{
  if(!files[path]){
    const response=await fetch('/mini/'+path)
    if(!response.ok)throw Error('页面资源不存在 '+path)
    files[path]=await response.text()
  }
  return files[path]
}
const scale=s=>s.replace(/([.\d]+)rpx/g,(_,n)=>Number(n)*screenEl.clientWidth/750+'px')
function toastMsg({title}){
  toast.textContent=title
  toast.hidden=false
  clearTimeout(timer)
  timer=setTimeout(()=>toast.hidden=true,2400)
}
function filePicker(options){
  const input=document.createElement('input')
  input.type='file';input.accept='image/png,image/jpeg'
  input.oncancel=()=>options.fail()
  input.onchange=()=>{
    const file=input.files[0]
    if(!file)return options.fail()
    options.success({tempFiles:[{tempFilePath:file,size:file.size}]})
  }
  input.click()
}
const wx={
  env:{},getStorageSync:k=>sessionStorage.getItem(k),setStorageSync:(k,v)=>sessionStorage.setItem(k,v),removeStorageSync:k=>sessionStorage.removeItem(k),
  request:async opts=>{
    try{
      const res=await fetch('/api'+new URL(opts.url).pathname.slice(4)+new URL(opts.url).search,{method:opts.method,body:opts.data===undefined?undefined:JSON.stringify(opts.data),headers:opts.header})
      opts.success({statusCode:res.status,data:await res.json()})
    }catch(e){opts.fail(e)}
  },
  showToast:toastMsg,showModal:o=>o.success({confirm:confirm(o.title+'\n'+o.content)}),
  makePhoneCall:o=>toastMsg({title:'请使用手机拨打 '+o.phoneNumber}),
  setTabBarBadge:o=>{badgeText=o.text;const n=document.querySelector('.navItem:nth-child(4)');if(n)n.dataset.badge=badgeText},
  removeTabBarBadge:()=>wx.setTabBarBadge({text:''}),
  stopPullDownRefresh(){},chooseMedia:filePicker,
  getFileSystemManager:()=>({readFile(o){
    const reader=new FileReader()
    reader.onload=()=>o.success({data:reader.result.split(',')[1]})
    reader.onerror=()=>o.fail()
    reader.readAsDataURL(o.filePath)
  }}),
  previewImage({urls}){
    const dialog=document.querySelector('dialog')
    dialog.querySelector('img').src=urls[0]
    dialog.querySelector('button').onclick=()=>dialog.close()
    dialog.showModal()
  },
  switchTab:o=>openPage(o.url,'reset'),
  reLaunch:o=>openPage(o.url,'reset'),redirectTo:o=>openPage(o.url,'replace'),navigateTo:o=>openPage(o.url,'push'),
  navigateBack:()=>back()
}
function requireLocal(path){return modules[path.split('/').pop()]}
function evaluate(source,scope){
  if(!expressions.has(source))expressions.set(source,new Function('ctx','with(ctx){return ('+source+')}'))
  try{return expressions.get(source)(scope)}catch{return undefined}
}
function expand(value,scope){
  const expression=value.match(/^{{([^{}]+)}}$/)
  if(expression)return evaluate(expression[1],scope)
  return value.replace(/{{(.*?)}}/g,(_,expr)=>evaluate(expr,scope)??'')
}
function renderNode(node,parent,scope,page,inside=false){
  if(node.nodeType===3){
    if(node.nodeValue.trim())parent.append(document.createTextNode(expand(node.nodeValue,scope)??''))
    return
  }
  if(node.nodeType!==1)return
  const attr=k=>expand(node.getAttribute(k)||'',scope)
  if(!inside&&node.hasAttribute('wx-for')){
    const list=attr('wx-for')||[]
    const key=attr('wx-for-item')||'item',position=attr('wx-for-index')||'index'
    list.forEach((item,index)=>renderNode(node,parent,{...scope,[key]:item,[position]:index},page,true))
    return
  }
  if(node.hasAttribute('wx-if')&&!attr('wx-if'))return
  const tag=node.tagName
  const el=document.createElement(({view:'div',text:'span',image:'img',picker:'div',switch:'input'})[tag]||tag)
  parent.append(el)
  el.className=attr('class')||''
  if(attr('style'))el.style.cssText=scale(attr('style'))
  const dataset={}
  for(const a of node.attributes)if(a.name.startsWith('data-'))dataset[a.name.slice(5)]=attr(a.name)
  function emit(name,value){
    const action=attr('bind'+name)||attr('catch'+name)
    if(action)page[action]({currentTarget:{dataset},detail:{value}})
  }
  if(attr('bindtap')||attr('catchtap')){
    el.dataset.tap=attr('bindtap')||attr('catchtap')
    el.onclick=e=>{e.stopPropagation();emit('tap')}
  }
  if(attr('disabled'))el.disabled=true
  if(tag==='image'){
    const src=attr('src')||''
    if(src)el.src=src.startsWith('/')?'/mini'+src:src
    el.style.objectFit=attr('mode')==='aspectFill'?'cover':'contain'
  }
  if(tag==='input'||tag==='textarea'){
    el.value=attr('value')??''
    el.placeholder=attr('placeholder')
    if(attr('maxlength'))el.maxLength=Number(attr('maxlength'))
    if(attr('type')==='digit'||attr('type')==='number')el.inputMode='decimal'
    el.oninput=()=>{page.typing=true;emit('input',el.value);page.typing=false}
    el.onkeydown=e=>{if(e.key==='Enter')emit('confirm',el.value)}
  }
  if(tag==='switch'){
    el.type='checkbox';el.classList.add('switch');el.checked=!!attr('checked')
    el.onchange=()=>emit('change',el.checked)
  }
  for(const child of node.childNodes)renderNode(child,el,scope,page)
  if(tag==='picker'){
    el.classList.add('picker')
    const mode=attr('mode')
    const control=document.createElement(mode?'input':'select')
    if(mode){
      control.type=mode;control.value=attr('value')||'';control.min=attr('start')
      control.onclick=()=>{try{control.showPicker()}catch{}}
    }else{
      control.add(new Option('请选择',''))
      for(const [i,x] of (attr('range')||[]).entries())control.add(new Option(x[attr('range-key')]||x,i))
    }
    control.onchange=()=>{if(control.value!=='')emit('change',control.value)}
    el.append(control)
  }
}
function render(){
  if(!current)return
  const frag=document.createDocumentFragment()
  renderNode(current.template,frag,current.data,current)
  if(manifest.tabBar.list.some(item=>item.pagePath===current.route)){
    const bar=document.createElement('div')
    bar.className='nav'
    for(const tab of manifest.tabBar.list){
      const active=current.route===tab.pagePath
      const item=document.createElement('div')
      item.className='navItem'+(active?' active':'')
      const icon=document.createElement('img')
      icon.src='/mini/'+(active?tab.selectedIconPath:tab.iconPath)
      if(tab.pagePath==='pages/news/news')item.dataset.badge=badgeText
      item.append(icon,tab.text)
      item.onclick=()=>wx.switchTab({url:'/'+tab.pagePath})
      bar.append(item)
    }
    frag.firstChild.classList.add('withbar')
    frag.append(bar)
  }
  screenEl.replaceChildren(frag)
  document.querySelector('#title').textContent=current.title
  document.querySelector('#back').style.visibility=stack.length?'visible':'hidden'
}
async function openPage(url,mode){
  const [path,query]=url.slice(1).split('?')
  if(!manifest.pages.includes(path))throw Error('页面未注册 '+path)
  const [js,wxml,json,css]=await Promise.all(['.js','.wxml','.json','.wxss'].map(x=>textFile(path+x)))
  document.querySelector('#pageStyle').textContent=scale(css.replace(/ image\s*\{/g,' img{'))
  const xml=new DOMParser().parseFromString(wxml.replaceAll('wx:','wx-').replaceAll('&','&amp;'),'application/xml')
  if(xml.querySelector('parsererror'))throw Error(xml.querySelector('parsererror').textContent)
  if(current)current.onHide()
  if(mode==='reset')stack.length=0
  if(mode==='push'&&current){current.scroll=screenEl.scrollTop;stack.push(current)}
  Page=obj=>{
    current=obj
    obj.route=path
    obj.css=css
    obj.title=JSON.parse(json).navigationBarTitleText
    obj.template=xml.documentElement
    obj.setData=function(fields){
      Object.assign(obj.data,fields)
      if(obj===current&&!obj.typing&&!renderQueued){
        renderQueued=true
        queueMicrotask(()=>{renderQueued=false;render()})
      }
    }
    obj.onLoad(Object.fromEntries(new URLSearchParams(query)))
    screenEl.scrollTop=0
    obj.onShow()
  }
  new Function('require','wx','Page',js)(requireLocal,wx,Page)
}
function back(){
  if(!stack.length)return
  current.onHide()
  current=stack.pop()
  document.querySelector('#pageStyle').textContent=scale(current.css.replace(/ image\s*\{/g,' img{'))
  render()
  screenEl.scrollTop=current.scroll
  current.onShow()
}
async function start(){
  manifest=JSON.parse(await textFile('app.json'))
  const style=document.createElement('style')
  document.head.append(style)
  const pageStyle=document.createElement('style')
  pageStyle.id='pageStyle'
  document.head.append(pageStyle)
  const css=(await textFile('app.wxss')).replace(/^page\{/,'#screen{').replace(/ image\{/g,' img{')
  function size(){style.textContent=scale(css);render()}
  size()
  window.onresize=size
  for(const name of ['config','lib']){
    const obj={exports:{}}
    new Function('module','require','wx',await textFile('utils/'+name+'.js'))(obj,requireLocal,wx)
    modules[name]=obj.exports
  }
  document.addEventListener('visibilitychange',()=>{if(current)document.hidden?current.onHide():current.onShow()})
  document.querySelector('#back').onclick=back
  document.querySelector('#reload').onclick=()=>current.refresh()
  await openPage('/'+manifest.pages[0],'reset')
}
start().catch(e=>toastMsg({title:e.message}))
