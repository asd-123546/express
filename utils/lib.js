const {baseURL,connectionHint}=require('./config')
const states={PENDING:'待接单',ACCEPTED:'已接单',IN_PROGRESS:'进行中',WAIT_CONFIRM:'待确认',COMPLETED:'已完成',CANCELLED:'已取消',EXPIRED:'已过期'}
const proofs={PICKUP:'取件凭证',DELIVERY:'交付凭证',OTHER:'其他说明'}
const roles={USER:'发布者',RUNNER:'跑腿员',ADMIN:'管理员',SYSTEM:'系统'}
const kinds={NOTICE:'通知',ACTIVITY:'活动',SERVICE:'服务调整'}
const problems={MISSING:'未按要求取件',DAMAGE:'物品损坏或丢失',DELAY:'配送延误',DISPUTE:'沟通争议',FALSE:'虚假完成',OTHER:'其他'}
const caseStates={PENDING:'待处理',PROCESSING:'处理中',RESOLVED:'已处理',REJECTED:'已驳回'}
const tabPages=['home','hall','post','news','profile']
let pending=null,intent='',badgeSequence=0
function resume(){
  const next=intent||'home'
  intent=''
  if(tabPages.includes(next.split('?')[0]))return nav(next)
  return wx.redirectTo({url:'/pages/'+next.split('?')[0]+'/'+next})
}
async function badge(known){
  const seq=++badgeSequence
  const token=wx.getStorageSync('token')
  try{
    const n=token?(typeof known==='number'?known:(await api('/users/me/notifications/unread-count')).count):0
    if(seq!==badgeSequence||token!==wx.getStorageSync('token'))return
    if(!wx.setTabBarBadge)return n
    if(n)wx.setTabBarBadge({index:3,text:n>99?'99+':String(n),fail:()=>{}})
    else wx.removeTabBarBadge({index:3,fail:()=>{}})
    return n
  }catch(e){}
}

// switchTab 不接受查询参数。目标页的 onShow 只消费一次筛选条件。
function nav(destination,reset=false){
  const [key,search]=destination.split('?')
  if(key==='home'||key==='login')intent=''
  if(key!=='home'&&key!=='login'&&!wx.getStorageSync('token')){
    intent=destination
    return wx.navigateTo({url:'/pages/login/login'})
  }
  const url='/pages/'+key+'/'+key
  if(tabPages.includes(key)){
    pending=null
    if(search){
      const params={}
      for(const part of search.split('&')){
        const [k,v]=part.split('=')
        params[k]=decodeURIComponent(v||'')
      }
      pending={key,params}
    }
    return wx.switchTab({url})
  }
  return wx[reset?'reLaunch':'navigateTo']({url:url+(search?'?'+search:'')})
}
const tip=title=>wx.showToast({title,icon:'none',duration:2200})
function api(path,method='GET',data){
  if(!baseURL)return Promise.reject(Error('请使用为正式服务构建的小程序版本'))
  const session=wx.getStorageSync('token')||''
  return new Promise((resolve,reject)=>wx.request({
    url:baseURL+path,method,data,timeout: path==='/config' ? 3500 : 15000,
    header:{Authorization:'Bearer '+session,'content-type':'application/json'},
    success(res){
      if(session!==(wx.getStorageSync('token')||''))return reject(Error('账号已切换'))
      const body=res.data||{}
      if(body&&body.code===0)return resolve(body.data)
      if(res.statusCode===401&&wx.getStorageSync('token')){
        clearImageCache()
        wx.removeStorageSync('token')
        nav('login',true)
      }
      reject(Object.assign(Error(body.message||'请求失败，请重试'),{status:res.statusCode,data:body.data}))
    },fail(){reject(Error(connectionHint||'连接失败，请检查服务地址或网络'))}
  }))
}
const post=(url,data)=>api(url,'POST',data||{})
const put=(url,data)=>api(url,'PUT',data||{})
const yuan=value=>value==null?'未设置报酬':'¥'+(value/100).toFixed(2)
function fmt(t,short=false){
  if(!t)return ''
  const s=new Date(t+28800000).toISOString()
  return s.slice(short?5:0,16).replace('T',' ')
}
const date=t=>fmt(t).slice(0,10)
function order(o){
  return {...o,state:states[o.status],money:yuan(o.reward),time:fmt(o.created,true),due:o.expected?fmt(o.expected,true):'时间不限',
    origin:[o.area,o.pickup].filter(Boolean).join(' · '),dest:[o.destArea,o.destination].filter(Boolean).join(' · '),
    urgent:!!o.expected&&o.expected-Date.now()<=1800000&&o.status==='PENDING',
    breakdown:(o.parts||[]).map(p=>({name:({region:'区域',preference:'类型',time:'时间',reward:'报酬',fresh:'新鲜度'})[p.key],detail:p.raw.toFixed(1)+' × '+p.weight+'% = '+p.value.toFixed(2)})),
    why:(o.reasons||[]).join(' · ')}
}
function confirm(title,content=''){
  return new Promise(resolve=>wx.showModal({title,content,confirmColor:'#087955',success:r=>resolve(r.confirm),fail:()=>resolve(false)}))
}
const query=obj=>Object.keys(obj).filter(k=>obj[k]!==''&&obj[k]!=null).map(k=>k+'='+encodeURIComponent(obj[k])).join('&')
async function upload(){
  if(wx.requirePrivacyAuthorize)await new Promise((resolve,reject)=>wx.requirePrivacyAuthorize({
    success:resolve,fail:()=>reject(Error('未同意隐私指引，未选择或上传图片'))
  }))
  return new Promise((resolve,reject)=>{
    wx.chooseMedia({count:1,mediaType:['image'],sizeType:['compressed'],sourceType:['album','camera'],
      success:r=>{
        const file=r.tempFiles[0]
        if(file.size>3145728)return reject(Error('请选取 3 MB 以内的图片'))
        wx.getFileSystemManager().readFile({filePath:file.tempFilePath,encoding:'base64',
          success:result=>post('/files/images',{data:result.data}).then(x=>resolve(x.id),reject),
          fail:()=>reject(Error('读取图片失败'))})
      },fail:e=>/cancel/i.test(e.errMsg||'')?resolve(null):reject(Error('无法选择图片，请检查相机或相册权限'))})
  })
}
// 文件名只含本次登录的随机标记，不写入 token。兼容清理旧版固定文件名。
let imageScope='',previewPending=false
function clearImageCache(previewsOnly=false){
  previewPending=false
  if(!previewsOnly)imageScope=Date.now().toString(36)+Math.random().toString(36).slice(2)
  if(!wx.env||!wx.env.USER_DATA_PATH||!wx.getFileSystemManager)return
  try{
    const fs=wx.getFileSystemManager(),dir=wx.env.USER_DATA_PATH
    for(const name of fs.readdirSync(dir)){
      const match=/^qinghe-(avatar|preview)(?:-[a-z0-9]+)?\.(png|jpg)$/.exec(name)
      if(!match||(previewsOnly&&match[1]!=='preview'))continue
      try{fs.unlinkSync(dir+'/'+name)}catch(e){/* 文件占用时下次清理 */}
    }
  }catch(e){/* 无法枚举时仍继续退出登录 */}
}
async function imageSource(id,slot='preview'){
  if(!imageScope)clearImageCache()
  const scope=imageScope,token=wx.getStorageSync('token')
  const {url}=await api('/files/images/'+id)
  if(scope!==imageScope||token!==wx.getStorageSync('token'))throw Error('账号已切换')
  if(wx.env&&wx.env.USER_DATA_PATH){
    const file=wx.env.USER_DATA_PATH+'/qinghe-'+slot+'-'+scope+'.'+(url.includes('image/png')?'png':'jpg')
    wx.getFileSystemManager().writeFileSync(file,url.split(',')[1],'base64')
    return file
  }
  return url
}
async function showImage(id){
  const file=await imageSource(id)
  previewPending=true
  wx.previewImage({urls:[file],fail:()=>clearImageCache(true)})
}
function page(name,options){
  const methods={
    onLoad(params){this.seq=0;this.params=params||{};if(options.init)options.init.call(this,this.params)},
    onHide(){this.visible=false;this.seq++;clearInterval(this.ticker);if(options.leave)options.leave.call(this)},
    onUnload(){this.onHide()},
    onShow(){
      if(!imageScope)clearImageCache()
      else if(previewPending)clearImageCache(true)
      this.visible=true
      clearInterval(this.ticker)
      if(name!=='login'&&name!=='home'&&!wx.getStorageSync('token')){
        intent=name+(query(this.params)?'?'+query(this.params):'')
        return wx.reLaunch({url:'/pages/login/login'})
      }
      if(tabPages.includes(name)&&name!=='home'&&name!=='news')badge()
      if(tabPages.includes(name)||options.tick)this.ticker=setInterval(()=>{
        if(!this.visible||this.busy||this.data.loading)return
        if(tabPages.includes(name)&&name!=='news')badge().then(n=>{if(name==='home'&&this.visible&&typeof n==='number'&&n!==this.data.unread)this.setData({unread:n})})
        if(options.tick)options.tick.call(this)
      },options.interval||15000)
      if(pending && pending.key===name){
        const args=pending.params
        pending=null
        this.params=args
        if(options.init)options.init.call(this,args)
      }
      return this.refresh()
    },
    onPullDownRefresh(){return this.refresh().finally(()=>wx.stopPullDownRefresh())},
    async refresh(){
      const seq=++this.seq
      this.setData({loading:true,error:''})
      try{await this.load(seq)}catch(e){if(seq===this.seq){this.setData({error:e.message});tip(e.message)}}
      finally{if(seq===this.seq)this.setData({loading:false})}
    },
    async run(fn){
      if(this.busy)return
      this.busy=true
      this.setData({busy:true})
      try{await fn()}catch(e){tip(e.message)}
      finally{this.busy=false;this.setData({busy:false})}
    },
    privacy(){
      const unavailable=()=>tip('请在微信小程序设置中查看隐私保护指引')
      if(!wx.openPrivacyContract)return unavailable()
      wx.openPrivacyContract({fail:unavailable})
    },
    go(e){
      const d=e.currentTarget.dataset
      if(name==='home'&&this.data.guest&&d.page.startsWith('detail?'))return nav('hall')
      nav(d.page,!!d.reset)
    },
    input(e){const key=e.currentTarget.dataset.key;this.setData({[key]:e.detail.value})},
    image(e){return this.run(()=>showImage(e.currentTarget.dataset.id))},
    async more(){
      if(this.data.loading||!this.data.hasMore)return
      return this.run(()=>this.list(this.data.pageNum+1,this.seq))
    },
    savePage(result,mapper=x=>x){
      const records=(result.pageNum>1?this.data.records:[]).concat(result.records.map(mapper))
      this.setData({records,pageNum:result.pageNum,hasMore:records.length<result.total,total:result.total})
    },
    ...options
  }
  methods.data={name,loading:false,error:'',empty:'',busy:false,records:[],pageNum:1,hasMore:false,total:0,...options.data}
  return methods
}
module.exports={clearImageCache,resume,badge,api,post,put,nav,tip,fmt,date,order,yuan,page,confirm,query,upload,imageSource,states,roles,proofs,kinds,problems,caseStates}
