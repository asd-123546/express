const app=document.querySelector('#app'),modal=document.querySelector('#modal'),photo=document.querySelector('#photo')
const toast=document.querySelector('#toast')
const states={PENDING:'待接单',ACCEPTED:'已接单',IN_PROGRESS:'进行中',WAIT_CONFIRM:'待确认',COMPLETED:'已完成',CANCELLED:'已取消',EXPIRED:'已过期'}
const scenes={EXPRESS:'代取快递',PURCHASE:'代买商品',DELIVERY:'代送物品'}
const kinds={NOTICE:'通知',ACTIVITY:'活动',SERVICE:'服务调整'}
const announcements={DRAFT:'草稿',PUBLISHED:'已发布',OFFLINE:'已下线'}
const cases={PENDING:'待处理',PROCESSING:'处理中',RESOLVED:'已处理',REJECTED:'已驳回'}
const problems={MISSING:'未按要求取件',DAMAGE:'物品损坏或丢失',DELAY:'配送延误',DISPUTE:'沟通争议',FALSE:'虚假完成',OTHER:'其他'}
const roles={USER:'发布者',RUNNER:'跑腿员',ADMIN:'管理员',SYSTEM:'系统'}
const types={PICKUP:'取件凭证',DELIVERY:'交付凭证',OTHER:'其他说明'}
const nav={dashboard:'运营概览',users:'用户管理',applications:'跑腿员审核',credits:'信用记录',appeals:'信用申诉',orders:'订单管理',alerts:'超时订单',complaints:'投诉处理',evaluations:'评价管理',categories:'分类管理',announcements:'校园公告',experiment:'推荐分析',settings:'系统设置',reconciliation:'数据库核验',audit:'操作日志'}
const captions={reconciliation:'比对订单、时间线、凭证、账单和评价',applications:'核验学生身份，查看材料会写入日志',credits:'信用变更记录与原因',appeals:'核实申诉并返还误扣分值',alerts:'按订单轮次查看提醒，可进入详情核实进度',evaluations:'核实用户反馈并管理评价展示',experiment:'比较两种列表的曝光和接单情况',settings:'管理接单规则、报表、备份和密码',dashboard:'按创建日期查看订单与新增用户，排行按接单时间统计',users:'查看账号状态与关联订单',orders:'查询履约进度，核实并处理异常订单',categories:'维护发布入口，修改不会影响历史订单',complaints:'核对沟通记录和证据，跟进反馈进度',announcements:'管理校园通知、活动和服务调整',audit:'追溯管理员的关键操作与查阅记录'}
const brand='<div class="brand"><i class="mark">禾</i><div>青禾校园跑腿<small>管理工作台</small></div></div>'
let token=sessionStorage.getItem('adminToken'),demo=false,database='未确认数据库',section='dashboard',filters={},pageNum=1,rows=[],cats={},timer,busy=false,revision=0
const esc=x=>String(x??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]))
const time=t=>t?new Date(t+28800000).toISOString().slice(0,16).replace('T',' '):'—'
const date=t=>time(t).slice(0,10)
const yuan=n=>n==null?'未设置报酬':'¥'+(n/100).toFixed(2)
const empty=()=>'<div class="empty">暂无数据</div>'
const btn=(text,action,id='',style='link',disabled=false)=>`<button type="button" class="${style}" data-action="${action}" data-id="${id}" ${disabled?'disabled':''}>${text}</button>`
const pill=(name,level='')=>`<span class="pill ${level}">${esc(name)}</span>`
const enabled=x=>pill(x?'启用':'停用',x?'':'dim')
const options=(dict,current,placeholder='')=>(placeholder?`<option value="">${placeholder}</option>`:'')+Object.entries(dict).map(([k,v])=>`<option value="${esc(k)}" ${String(current)===k?'selected':''}>${esc(v)}</option>`).join('')
const select=(name,dict,current,ph='')=>`<select name="${name}">${options(dict,current,ph)}</select>`
const field=(label,name,val='',type='text',required=true)=>`<label>${label}<input type="${type}" name="${name}" value="${esc(val)}" ${required?'required':''}></label>`
const area=(label,name,val='',max=1000)=>`<label class="wide">${label}<textarea name="${name}" maxlength="${max}" required>${esc(val)}</textarea></label>`
const form=(action,body,label,id='')=>`<form class="form" data-form="${action}" data-id="${id}">${body}<button class="wide">${label}</button></form>`
const dl=obj=>'<dl>'+Object.entries(obj).map(([key,v])=>`<dt>${key}</dt><dd>${esc(v==null||v===''?'—':v)}</dd>`).join('')+'</dl>'
function message(text){
  ;(modal.open?modal:document.body).prepend(toast)
  toast.textContent=text
  toast.hidden=false
  clearTimeout(timer)
  timer=setTimeout(()=>toast.hidden=true,3200)
}
function dialog(title,html){
  document.body.append(toast)
  toast.hidden=true
  modal.innerHTML=`<header class="between"><h2>${title}</h2>${btn('关闭 ×','close')}</header>${html}`
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
}
function logout(){
  sessionStorage.removeItem('adminToken')
  token=''
  modal.close()
  app.innerHTML=`<div class="login"><form data-form="login">${brand}<h1>管理员登录</h1><p class="muted">请使用平台管理账号登录</p>
  <label>账号<input name="username" autocomplete="username" placeholder="管理员账号" required></label>
  <label>密码<input type="password" name="password" autocomplete="current-password" placeholder="请输入密码" required></label>
  <button>登录工作台</button>${demo?'<p style="margin-top:16px" class="muted">本机演示 · '+database+'<br>账号 admin，初始密码见 data/demo-admin.txt，修改后请使用新密码。</p>':''}</form></div>`
}
async function api(path,method='GET',data){
  const url=path==='/auth/logout'||path.startsWith('/files/')?'/api'+path:'/api/admin'+path
  const res=await fetch(url,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(data)})
  const json=await res.json()
  if(res.status===401&&token)logout()
  if(json.code)throw Error(json.message)
  return json.data
}
const put=(path,d)=>api(path,'PUT',d)
const post=(path,d={})=>api(path,'POST',d)
function shell(){
  app.innerHTML=`<aside>${brand}<nav>${Object.entries(nav).map(([key,label],i)=>
    (i===1?'<small>成员管理</small>':i===5?'<small>订单与售后</small>':i===9?'<small>平台运营</small>':'')+`<a href="#${key}" class="${section===key?'active':''}">${icon(({applications:'done',credits:'orders',appeals:'complaints',alerts:'time',evaluations:'done',experiment:'dashboard',settings:'categories',reconciliation:'orders'})[key]||key)}${label}</a>`).join('')}</nav>
    <div class="person"><div class="face">管</div><div><b>admin</b><small>平台管理员</small></div></div></aside>
    <main><div class="bar"><div class="row">管理工作台　/　<b>${nav[section]}</b></div><div class="row">${demo?'<span><i class="dot"></i>本机演示 · '+database+'</span><a target="_blank" rel="noopener" href="/">打开用户端 ↗</a>':''}${btn('退出登录','logout')}</div></div>
    <div class="content"><div class="heading between"><div><h1>${nav[section]}</h1><p>${captions[section]}</p></div><div id="tools" class="tools"></div></div>
    <div id="body">加载中…</div></div></main>`
}
const filterInput=(key,ph,type='text')=>`<input aria-label="${ph}" placeholder="${ph}" type="${type}" name="${key}" value="${esc(filters[key])}">`
const dates=()=>filterInput('from','起始日期','date')+' 至 '+filterInput('to','结束日期','date')
const filterSelect=(key,dict,ph)=>select(key,dict,filters[key],ph)
function filterBar(){
 let body=''
 if(section==='reconciliation')body=filterInput('no','完整订单编号')+filterSelect('result',{issue:'仅看异常',ok:'仅看一致'},'全部核验结果')
 if(section==='applications')body=filterSelect('status',reviewStates,'全部状态')
 if(section==='credits')body=filterInput('userId','用户 ID','number')
 if(section==='alerts')body=filterSelect('active',{1:'仍待处理'},'全部提醒')
 if(section==='experiment')body=dates()
 if(section==='dashboard')return `<form class="tools" data-form="filter">${select('period',{day:'按日',week:'按周',month:'按月'},filters.period)}${dates()}<button>查询</button>${btn('近 30 天','month','','weak')}</form>`
 if(section==='users')body=filterInput('keyword','昵称或用户编号')+filterSelect('enabled',{1:'启用',0:'停用'},'全部状态')
 if(section==='orders')body=filterInput('keyword','订单编号或标题')+filterInput('publisherId','发布者 ID','number')+filterInput('runnerId','跑腿员 ID','number')+filterSelect('categoryId',cats,'全部分类')+filterSelect('status',states,'全部状态')+dates()
 if(section==='complaints')body=filterInput('keyword','投诉编号或描述')+filterSelect('type',problems,'全部类型')+filterSelect('status',cases,'全部进度')+dates()
 if(section==='announcements')body=filterInput('keyword','搜索公告标题')+filterSelect('category',kinds,'全部类别')+filterSelect('status',announcements,'全部状态')+dates()
 if(section==='audit')body=filterInput('keyword','操作或内容')+filterSelect('subject',{applications:'跑腿员审核',credits:'信用',appeals:'申诉',settings:'系统',admins:'管理员',income:'账单',orders:'订单',users:'用户',categories:'分类',complaints:'投诉',announcements:'公告'},'全部对象')+dates()
 return body?`<form class="filters" data-form="filter">${body}<button>查询</button>${btn('重置','reset','','weak')}</form>`:''
}
const columns={...platformColumns,
 users:['编号','昵称','联系电话','校区 / 区域','注册时间','状态','操作'],
 orders:['订单 / 编号','类型','发布者','跑腿员','约定报酬','状态','创建时间','操作'],
 categories:['序号','分类名称','编码','场景','说明','状态','操作'],
 complaints:['投诉编号','关联订单','提交人','类型','进度','提交时间','操作'],
 announcements:['标题','分类','状态','发布时间','有效期至','修改时间','操作'],
 audit:['时间','管理员','操作','对象','详情']
}
function cells(x){
 if(platformColumns[section])return platformCells(x)
 const id=x.id,detail=btn('详情','detail',id),edit=btn('编辑','edit',id),toggle=btn(x.enabled?'停用':'启用','toggle',id)
 if(section==='users')return ['#'+id,esc(x.nickname),esc(x.phone)||'—',esc(x.campus+' '+x.area),time(x.created),enabled(x.enabled),detail+toggle]
 if(section==='orders')return [`<b>${esc(x.title)}</b><small>${x.no}</small>`,esc(x.category),'#'+x.publisherId,x.runnerId?'#'+x.runnerId:'—',yuan(x.reward),pill(states[x.status],x.status==='CANCELLED'?'dim':x.status==='PENDING'?'warn':''),time(x.created),detail]
 if(section==='categories')return [x.sort,esc(x.name),esc(x.code),scenes[x.scene],esc(x.description),enabled(x.enabled),edit+toggle]
 if(section==='complaints')return [x.no,'#'+x.orderId,'#'+x.userId,problems[x.type],pill(cases[x.status],x.status==='PENDING'?'warn':''),time(x.created),detail]
 if(section==='announcements'){
  const published=x.status==='PUBLISHED'
  const label=!published?announcements[x.status]:x.publishAt>Date.now()?'待定时发布':x.expireAt&&x.expireAt<=Date.now()?'已过期':'已发布'
  return [(x.top?pill('置顶')+' ':'')+esc(x.title),kinds[x.category],pill(label,published?'':'dim'),time(x.publishAt),time(x.expireAt),time(x.updated),btn('预览','detail',id)+edit+btn(published?'下线':'发布',published?'offline':'publish',id)]
 }
 return [time(x.created),'#'+x.adminId,esc(x.action),(nav[x.subject]||({admins:'管理员',income:'账单'})[x.subject]||'系统')+' #'+x.target,esc(x.detail)]
}
function table(result){
 const header=columns[section].map(s=>'<th>'+s+'</th>').join('')
 const content=rows.map(x=>'<tr>'+cells(x).map((v,i)=>`<td class="${i===0||i===4&&['audit','categories'].includes(section)?'wrap':''}">${v}</td>`).join('')+'</tr>').join('')
 const pages=Math.max(1,Math.ceil(result.total/(result.pageSize||100)))
 return `<section class="panel">${filterBar()}<div class="scroll"><table><thead><tr>${header}</tr></thead><tbody>${content}</tbody></table></div>
 ${rows.length?'':empty()}<footer><small>共 ${result.total} 条记录</small>${section==='categories'?'':`<div class="row">${btn('上一页','page',pageNum-1,'weak',pageNum<=1)}${pageNum} / ${pages}${btn('下一页','page',pageNum+1,'weak',pageNum>=pages)}</div>`}</footer></section>`
}
async function refresh(){
 const rev=++revision
 const tools=document.querySelector('#tools')
 if(!tools)return
 tools.innerHTML=section==='dashboard'?filterBar():((['categories','announcements'].includes(section)?btn(section==='categories'?'＋ 新增分类':'＋ 新建公告','edit','',''):'')+btn('刷新','refresh','','weak'))
 if(section==='orders')cats=Object.fromEntries((await api('/categories')).map(x=>[x.id,x.name]))
 const data=await api('/'+section+'?'+new URLSearchParams({...filters,pageNum,pageSize:12}))
 if(rev!==revision)return
 const result=Array.isArray(data)?{records:data,total:data.length}:data
 rows=result.records||[]
 if(section==='reconciliation'){
   const d=result.database
   document.querySelector('.heading p').textContent=d.engine+' '+d.version+'　'+d.tables+' 张表　'+d.users+' 个用户　'+d.orders+' 笔订单　'+d.events+' 条事件　'+d.bills+' 笔有效账单'
 }
 document.querySelector('#body').innerHTML=section==='dashboard'?dashboard(data):section==='settings'?settingsPanel(data):section==='experiment'?experiment(data):table(result)
}
function defaults(days=7){return section==='dashboard'?{period:'day',from:date(Date.now()-(days-1)*86400000),to:date(Date.now())}:{}}
async function navigate(){
 if(!token)return logout()
 const [key,q]=location.hash.slice(1).split('?')
 section=Object.hasOwn(nav,key)?key:'dashboard'
 filters=defaults()
 const query=new URLSearchParams(q)
 if(section==='orders')for(const k of ['publisherId','runnerId'])if(query.get(k))filters[k]=Number(query.get(k))
 pageNum=1
 modal.close()
 shell()
 try{await refresh()}catch(e){message(e.message)}
}
function edit(x={}){
 if(section==='categories'){
  const common=field('分类名称','name',x.name)+field('排序（0 至 9999）','sort',x.sort??10,'number')+field('分类说明','description',x.description,'text',false)
  dialog(x.id?'编辑分类':'新增分类',form('category',(x.id?'':field('唯一编码','code')+`<label>适用场景${select('scene',scenes)}</label>`)+common,'保存分类',x.id))
 }else{
  const local=t=>t?time(t).replace(' ','T'):''
  dialog(x.id?'编辑公告':'新建公告',form('announcement',
   field('公告标题','title',x.title)+`<label>分类${select('category',kinds,x.category)}</label>`+
   field('计划发布（留空即手动发布）','publishAt',local(x.publishAt),'datetime-local',false)+field('有效期至（留空长期有效）','expireAt',local(x.expireAt),'datetime-local',false)+
   area('正文','content',x.content,10000)+`<label class="wide"><span><input style="width:auto" type="checkbox" name="top" ${x.top?'checked':''}> 置顶展示</span></label>`,
   x.id?'保存修改':'保存为草稿',x.id))
 }
}
function imageBtn(id,orderId,label='查看图片'){return id?btn(label,'image',id+'-'+orderId):''}
function reviewForm(id,round){
 return `<h3>沟通记录和凭证</h3><div class="sub"><small>仅供投诉核实和异常处理使用，查阅事由将写入操作日志。</small>
 <form data-form="review" data-id="${id}"><input name="reason" placeholder="填写具体查阅事由" maxlength="200" required>
 <div class="flex">接单轮次${select('round',Object.fromEntries(Array.from({length:round+1},(_,i)=>[i,i===0?'发单':i])),round)}<button>授权查阅</button></div></form><div id="evidence"></div></div>`
}
let review=null
async function seeEvidence(n=1){
 const {orderId,reason,round}=review
 const {messages,proofs}=await post('/orders/'+orderId+'/review?pageNum='+n,{reason,round})
 document.querySelector('#evidence').innerHTML='<h3>凭证</h3>'+(
  proofs.map(x=>`<div>${time(x.created)} ${types[x.type]} ${x.removed?'（已移除）':''}　${esc(x.remark)} ${imageBtn(x.image,orderId)}</div>`).join('')||'暂无凭证')+
  '<h3>沟通记录</h3>'+(messages.records.map(x=>`<div class="event"><small>#${x.sender} · ${time(x.created)}</small><div class="pre">${esc(x.content)}</div>${imageBtn(x.image,orderId)}</div>`).join('')||'暂无消息')+
  (n>1?btn('上一页','reviewPage',n-1):'')+(n*messages.pageSize<messages.total?btn('下一页','reviewPage',n+1):'')
}
function orderDetail(o){
 const x=o.extra
 const facts={'订单编号':o.no,'任务标题':o.title,'分类与状态':o.category+' · '+states[o.status],'任务说明':o.description,
 '取件地点':[o.campus,o.area,o.pickup].join(' '),'送达地点':[o.destCampus,o.destArea,o.destination].join(' '),
 '任务详情':o.scene==='EXPRESS'?x.company||'快递代取':x.item+' × '+x.quantity+' '+(x.handover||''),
 ...(o.scene==='PURCHASE'?{'购物预算':x.budget==null?'未设置':yuan(x.budget),'替代要求':x.substitute?(x.rule||'可替代'):'不接受替代商品'}:{}),
 '约定报酬':yuan(o.reward),'期望送达':time(o.expected),'参与人':o.people.map(p=>(o.publisherId===p.id?'发布者':'跑腿员')+' #'+p.id+' '+p.nickname+' '+p.phone).join('\n')}
 const log=o.timeline.map(t=>`<div class="event"><b>${esc(t.title)}</b>　<small>${roles[t.role]} #${t.actor} · ${time(t.created)}</small>
 <div class="muted">${states[t.previous]||'创建'} → ${states[t.status]}</div><div class="pre">${esc(t.remark)}</div></div>`).join('')
 const actions={}
 if(!['CANCELLED','COMPLETED','EXPIRED'].includes(o.status))actions.close='异常关闭'
 if(o.status==='ACCEPTED')actions.release='解除接单，回到大厅'
 if(o.status==='WAIT_CONFIRM')actions.complete='核实完成（不生成收入）'
 if(o.status==='COMPLETED')actions.reverse='撤销完成并冲正账单'
 const intervention=Object.keys(actions).length?'<h3>异常处理</h3>'+form('handle',`<label>操作${select('action',actions)+'<input type="hidden" name="round" value="'+o.round+'">'}</label>`+field('处理原因','reason'),'确认干预',o.id):''
 const ev=o.evaluation
 const rating=ev?'<h3>服务评价</h3>'+dl({'评分':ev.rating,'原文':ev.content})+form('moderate',field('管理原因','reason')+`<input type="hidden" name="hidden" value="${ev.hidden?0:1}">`,ev.hidden?'恢复显示':'隐藏评价',o.id):''
 dialog('订单详情',dl(facts)+'<h3>履约时间线</h3>'+log+rating+reviewForm(o.id,o.round)+intervention)
}
async function detail(id){
 const x=await api('/'+section+'/'+id)
 if(section==='orders')return orderDetail(x)
 if(section==='users')return dialog('用户详情',dl({'编号':x.id,'昵称':x.nickname,'信用分':x.balance+' · '+x.grade,'认证':reviewStates[x.verification]||'未申请','手机号':x.phone,'注册时间':time(x.created),'账号状态':x.enabled?'启用':'禁用'})+btn('查看发布','published',id,'soft')+' '+btn('查看承接','accepted',id,'soft'))
 if(section==='announcements')return dialog('公告预览',dl({'标题':x.title,'类别':kinds[x.category],'置顶':x.top?'是':'否','状态':announcements[x.status],'创建人':'管理员 #'+x.adminId,'创建时间':time(x.created),'最后修改':time(x.updated),'发布人':x.publisher?'管理员 #'+x.publisher:'—','发布时间':time(x.publishAt),'有效期至':time(x.expireAt),'正文':x.content}))
 const active=['PENDING','PROCESSING'].includes(x.status)
 const next={...cases}
 delete next.PENDING
 delete next[x.status]
 dialog('投诉详情',dl({'投诉编号':x.no,'投诉人':'#'+x.userId,'类型':problems[x.type],'当前进度':cases[x.status],'问题描述':x.description,'关联订单':x.order.no+' · '+x.order.title+' · '+states[x.order.status]})+
  imageBtn(x.image,x.orderId,'查看投诉证据')+btn('查看订单详情','related',x.orderId)+reviewForm(x.orderId,x.round)+
  '<h3>处理记录</h3>'+(x.actions.map(t=>`<div class="event"><small>${time(t.created)} · 管理员 #${t.adminId}</small><div class="pre">${esc(t.detail)}</div></div>`).join('')||'暂无处理记录')+
  (x.canScore?penaltyForm(id,false,x.type==='FALSE'):'')+
  (active?form('case',`<label>更新进度${select('status',next)}</label>`+area('处理意见','result'),'提交处理结果',id):''))
}
async function action(name,id){
 const x=rows.find(r=>r.id===Number(id))
 if(['verify','late','appeal','moderate','backup'].includes(name))return platformAction(name,id,x)
 switch(name){
  case 'resetWeights':{
    const fields=document.querySelector('form[data-form=settings]').elements
    for(const [key,value] of Object.entries({region:30,preference:25,time:20,reward:15,fresh:10}))fields[key].value=value
    return
  }
  case 'close':return modal.close()
  case 'logout':try{await post('/auth/logout')}finally{logout()}return
  case 'refresh':return refresh()
  case 'month':filters=defaults(30);return refresh()
  case 'reset':filters=defaults();pageNum=1;return refresh()
  case 'page':pageNum=Number(id);return refresh()
  case 'published':location.hash='orders?publisherId='+id;return
  case 'accepted':location.hash='orders?runnerId='+id;return
  case 'detail':return detail(id)
  case 'related':return orderDetail(await api('/orders/'+id))
  case 'reviewPage':return seeEvidence(Number(id))
  case 'edit':return edit(x)
  case 'hidePhoto':return photo.close()
  case 'image':{
   const [image,orderId]=id.split('-')
   const reason=review?.orderId===orderId?review.reason:'核实投诉证据'
   photo.querySelector('img').src=(await api('/files/images/'+image+'?'+new URLSearchParams({orderId,reason}))).url
   return photo.showModal()
  }
  case 'toggle':
   if(!confirm('确认'+(x.enabled?'停用':'启用')+'该记录？'))return
   await put('/'+section+'/'+id+'/status',{enabled:!x.enabled})
   break
  case 'publish':case 'offline':
   if(!confirm(name==='publish'?'确认发布？生效时将通知全部正常用户。':'确认下线此公告？'))return
   await put('/announcements/'+id+'/'+name,{})
   break
 }
 await refresh()
 message('操作成功')
}
async function submit(f){
 const {form:name,id}=f.dataset
 const body=Object.fromEntries(new FormData(f))
 if(name==='login'){
   token=(await api('/auth/login', 'POST',body)).token
   sessionStorage.setItem('adminToken',token)
   return navigate()
 }
 if(name==='filter'){
   if(body.from&&body.to&&body.from>body.to)throw Error('结束日期不能早于开始日期')
   filters=body;pageNum=1
   return refresh()
 }
 if(name==='review'){
   review={orderId:id,reason:body.reason,round:Number(body.round)}
   return seeEvidence()
 }
 if(name==='verify')await put('/applications/'+id,body)
 if(name==='appeal')await put('/appeals/'+id,body)
 if(name==='penalty'){
   if(!confirm('确认已核实跑腿员责任并扣分？'))return
   await post('/penalties/'+id,body)
 }
 if(name==='settings')await put('/settings',body)
 if(name==='export')return downloadSheet(body.type,await post('/export',body))
 if(name==='password'){
   if(body.confirm!==body.next)throw Error('两次新密码不一致')
   await post('/password',{current:body.current,next:body.next})
   logout()
   return message('密码已更新，请重新登录')
 }
 if(name==='category')await (id?put('/categories/'+id,body):post('/categories',body))
 if(name==='announcement'){
  for(const key of ['publishAt','expireAt'])body[key]=body[key]?Date.parse(body[key]+':00+08:00'):null
  body.top=!!body.top
  await (id?put('/announcements/'+id,body):post('/announcements',body))
 }
 if(name==='case')await put('/complaints/'+id+'/status',body)
 if(name==='handle'){
   if(!confirm('确认执行订单干预？此操作会写入日志。'))return
   await post('/orders/'+id+'/handle',body)
 }
 if(name==='moderate')await put('/orders/'+id+'/evaluation',{...body,hidden:Number(body.hidden)})
 modal.close()
 await refresh()
 message('已保存')
}
async function run(fn){
 if(busy)return
 busy=true
 try{await fn()}catch(e){message(e.message||'请求失败')}finally{busy=false}
}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-action]')
 if(el)run(()=>action(el.dataset.action,el.dataset.id))
})
document.addEventListener('submit',e=>{e.preventDefault();run(()=>submit(e.target))})
window.addEventListener('hashchange',navigate)
fetch('/api/config').then(r=>r.json()).then(r=>{
  demo=r.data.demo
  if(r.data.database==='mysql')database='MySQL'
}).finally(navigate)
