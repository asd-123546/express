const {api,post,page,date,fmt,nav,tip,confirm}=require('../../utils/lib')
const nextRequestId=()=>Date.now()+'-'+Math.random().toString(36).slice(2)
Page(page('post',{
  data:{categories:[],addresses:[],cat:{},title:'',description:'',code:'',item:'',quantity:'1',company:'',handover:'',budget:'',rule:'',substitute:false,
    pickupId:null,destinationId:null,pickup:'',destination:'',contact:'',phone:'',reward:'',day:'',time:'',today:date(Date.now()),campus:'',area:'',destCampus:'',destArea:''},
  init(p){this.preselect=Number(p.id)||null},
  quick(e){
    const {minutes,reward}=e.currentTarget.dataset
    if(reward)return this.setData({reward:String(reward)})
    const at=fmt(Date.now()+minutes*60000)
    this.setData({day:at.slice(0,10),time:at.slice(11)})
  },
  saveDraft(){
    if(!this.draftKey)return
    const draft={categoryId:this.data.cat.id}
    for(const key of ['title','description','item','quantity','company','handover','budget','rule','substitute','reward'])draft[key]=this.data[key]
    wx.setStorageSync(this.draftKey,JSON.stringify(draft))
    this.setData({hasDraft:true})
    tip('已保存任务信息和报酬')
  },
  restoreDraft(){
    const raw=wx.getStorageSync(this.draftKey)
    if(!raw)return
    const draft=JSON.parse(raw)
    const cat=this.data.categories.find(c=>c.id===draft.categoryId)
    if(!cat)return tip('分类已停用，请重新选择')
    this.setData({...draft,cat,reselect:false,code:''})
    tip('请核对地址、时间和取件码')
  },
  async load(seq){
    const [cats,list,user]=await Promise.all(['/categories','/users/me/addresses','/users/me'].map(x=>api(x)))
    if(seq!==this.seq)return
    this.draftKey='qinghe.draft.'+user.id
    const addresses=list.map(x=>({...x,text:x.label+' · '+x.building+x.room+x.detail}))
    const chosen=this.preselect||this.data.cat.id
    // 原分类停用后保留已填字段，防止静默切换成另一类任务。
    const cat=chosen?(cats.find(x=>x.id===chosen)||{}):(this.data.reselect?{}:cats[0]||{})
    this.preselect=null
    this.setData({categories:cats,addresses,cat,reselect:!cat.id&&!!(chosen||this.data.reselect),hasDraft:!!wx.getStorageSync(this.draftKey),needsPhone:!user.phone,today:date(Date.now())})
    if(!this.requestId||this.pendingKey!=='qinghe.pendingOrder.'+user.id){
      this.pendingKey='qinghe.pendingOrder.'+user.id
      const pending=wx.getStorageSync(this.pendingKey)
      this.requestId=pending||nextRequestId()
      this.sentForm=null
      this.setData({uncertain:!!pending})
      this.setData({phone:user.phone,contact:user.nickname,campus:user.campus,area:user.area})
      if(list[0]&&list[0].isDefault)this.fill('destination',list[0])
    }else{
      if(!this.data.phone)this.setData({phone:user.phone})
      for(const key of ['pickup','destination']){
        const id=this.data[key+'Id']
        if(!id)continue
        const row=list.find(x=>x.id===id)
        if(!row){
          this.setData(key==='pickup'?{pickupId:null,pickup:'',campus:'',area:''}:{destinationId:null,destination:'',destCampus:'',destArea:'',contact:'',phone:''})
          tip('原地址已删除，请重新选择')
        }else if(row.updated!==this.data[key+'Version']){
          this.fill(key,row,true)
          this.setData({changed:true})
        }
      }
    }
  },
  choose(e){this.setData({reselect:false,cat:this.data.categories[e.currentTarget.dataset.index]})},
  selectAddress(e){this.fill(e.currentTarget.dataset.key,this.data.addresses[e.detail.value])},
  fill(key,a,keep=false){
    if(!a)return
    const loc=[a.building,a.room,a.detail].filter(Boolean).join(' ')
    const old=this.selected||{}
    this.setData(key==='pickup'?{pickupId:a.id,pickupVersion:a.updated,pickup:loc,campus:a.campus,area:a.area}:
      {destinationId:a.id,destinationVersion:a.updated,destination:loc,destCampus:a.campus,destArea:a.area,
       contact:keep&&this.data.contact!==old.contact?this.data.contact:a.contact,phone:keep&&this.data.phone!==old.phone?this.data.phone:a.phone})
    if(key==='destination')this.selected=a
  },
  manual(e){
    const k=e.currentTarget.dataset.key
    this.setData({[k]:e.detail.value,[['campus','area','pickup'].includes(k)?'pickupId':'destinationId']:null})
  },
  clear(){this.setData({time:'',day:''})},
  async publish(data){
    // 只持久化请求编号。取件码和联系方式仅在当前页内存中用于辨别表单是否变化。
    const snapshot=JSON.stringify(data)
    const previous=this.sentForm
    const retry=this.data.uncertain
    wx.setStorageSync(this.pendingKey,data.requestId)
    if(!retry)this.sentForm=snapshot
    try{return await post('/orders',data)}
    catch(e){
      const existing=e.status===409&&e.data&&e.data.reason==='ORDER_EXISTS'&&e.data.id
      if(existing){
        if(previous===snapshot)return e.data
        // 曾经成功的任务与当前输入可能不同。只有明确确认后才可另建一单。
        const again=await confirm('上一笔任务已发布','订单 '+e.data.no+' 已存在。确定将当前填写的内容另发一单？取消可查看原订单。')
        if(!again){nav('detail?id='+existing);return null}
        this.sentForm=null
        this.requestId=nextRequestId()
        this.setData({uncertain:false})
        return this.publish({...data,requestId:this.requestId})
      }
      if(!e.status||e.status>=500){
        this.setData({uncertain:true})
        throw Error('发布结果待确认，请重试核对')
      }
      if(!retry){
        wx.removeStorageSync(this.pendingKey)
        this.sentForm=null
      }
      if([404,409].includes(e.status))await this.refresh()
      throw e
    }
  },
  submit(){return this.run(async()=>{
    const d=this.data
    if(!this.requestId||!this.pendingKey)return tip('请等待发布信息加载完成')
    if(!d.cat.id)return tip(d.categories.length?'请重新选择任务分类':'没有启用的分类')
    if(d.title.trim().length<2||!d.description.trim())return tip('请填写标题和任务说明')
    if(d.cat.scene==='EXPRESS'?!d.code.trim():!d.item.trim())return tip('请补充取件码或物品信息')
    if(d.cat.scene!=='EXPRESS'&&!/^[1-9]\d{0,2}$/.test(d.quantity))return tip('数量须为 1 至 999 的整数')
    const validMoney=value=>!value||/^\d{1,7}(\.\d{1,2})?$/.test(value)
    if(!validMoney(d.reward)||(d.cat.scene==='PURCHASE'&&!validMoney(d.budget)))return tip('金额最多 7 位整数和 2 位小数')
    if(!d.pickup.trim()||!d.destination.trim())return tip('请填写取送地点')
    if(!d.contact.trim()||!/^1[3-9]\d{9}$/.test(d.phone))return tip('请核对联系人和手机号')
    if((!d.day)!==(!d.time))return tip('请同时填写日期和时间')
    const expected=d.day?Date.parse(d.day+'T'+d.time+':00+08:00'):null
    if(d.day&&(!Number.isFinite(expected)||expected<=Date.now()))return tip('请选择未来的时间')
    if(d.changed&&!await confirm('地址簿发生变化，请核对',d.pickup+' → '+d.destination+'\n'+d.contact+' '+d.phone))return
    const {item,quantity,company,code,handover,budget,substitute,rule}=d
    const data={categoryId:d.cat.id,requestId:this.requestId,expected,extra:{item,quantity,company,code,handover,budget,substitute,rule}}
    for(const k of ['title','description','pickup','destination','pickupId','destinationId','pickupVersion','destinationVersion','contact','phone','reward','campus','area','destCampus','destArea'])data[k]=d[k]
    const result=await this.publish(data)
    if(!result)return
    wx.removeStorageSync(this.pendingKey)
    this.requestId=null
    this.sentForm=null
    wx.removeStorageSync(this.draftKey)
    this.setData({title:'',description:'',code:'',item:'',quantity:'1',company:'',handover:'',budget:'',rule:'',substitute:false,
      changed:false,uncertain:false,hasDraft:false,pickupId:null,destinationId:null,pickup:'',destination:'',destArea:'',destCampus:'',reward:'',day:'',time:''})
    nav('detail?id='+result.id)
  })}
}))
