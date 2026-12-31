const {api,post,page,date,fmt,nav,tip,confirm}=require('../../utils/lib')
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
    this.setData({...draft,cat,code:''})
    tip('请核对地址、时间和取件码')
  },
  async load(seq){
    const [cats,list,user]=await Promise.all(['/categories','/users/me/addresses','/users/me'].map(x=>api(x)))
    if(seq!==this.seq)return
    this.draftKey='qinghe.draft.'+user.id
    const addresses=list.map(x=>({...x,text:x.label+' · '+x.building+x.room+x.detail}))
    const cat=cats.find(x=>x.id===(this.preselect||this.data.cat.id))||cats[0]||{}
    this.preselect=null
    this.setData({categories:cats,addresses,cat,hasDraft:!!wx.getStorageSync(this.draftKey),needsPhone:!user.phone,today:date(Date.now())})
    if(!this.requestId){
      this.requestId=Date.now()+'-'+Math.random().toString(36).slice(2)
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
  choose(e){this.setData({cat:this.data.categories[e.currentTarget.dataset.index]})},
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
  submit(){return this.run(async()=>{
    const d=this.data
    if(!d.cat.id)return tip('没有启用的分类')
    if(d.title.trim().length<2||!d.description.trim())return tip('请填写标题和任务说明')
    if(d.cat.scene==='EXPRESS'?!d.code.trim():!d.item.trim())return tip('请补充取件码或物品信息')
    if(!d.pickup.trim()||!d.destination.trim())return tip('请填写取送地点')
    if(!d.contact.trim()||!/^1[3-9]\d{9}$/.test(d.phone))return tip('请核对联系人和手机号')
    if((!d.day)!==(!d.time))return tip('请同时填写日期和时间')
    const expected=d.day?Date.parse(d.day+'T'+d.time+':00+08:00'):null
    if(d.day&&(!Number.isFinite(expected)||expected<=Date.now()))return tip('请选择未来的时间')
    if(d.changed&&!await confirm('地址簿发生变化，请核对',d.pickup+' → '+d.destination+'\n'+d.contact+' '+d.phone))return
    const {item,quantity,company,code,handover,budget,substitute,rule}=d
    const data={categoryId:d.cat.id,requestId:this.requestId,expected,extra:{item,quantity,company,code,handover,budget,substitute,rule}}
    for(const k of ['title','description','pickup','destination','pickupId','destinationId','pickupVersion','destinationVersion','contact','phone','reward','campus','area','destCampus','destArea'])data[k]=d[k]
    let result
    try{result=await post('/orders',data)}
    catch(e){if([404,409].includes(e.status))await this.refresh();throw e}
    this.requestId=null
    wx.removeStorageSync(this.draftKey)
    this.setData({title:'',description:'',code:'',item:'',quantity:'1',company:'',handover:'',budget:'',rule:'',substitute:false,
      changed:false,hasDraft:false,pickupId:null,destinationId:null,pickup:'',destination:'',destArea:'',destCampus:'',reward:'',day:'',time:''})
    nav('detail?id='+result.id)
  })}
}))
