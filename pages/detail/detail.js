const {api,post,page,order,nav,tip,roles,proofs,fmt,yuan,confirm,upload}=require('../../utils/lib')
Page(page('detail',{
  data:{o:null,reason:'',remark:'',rating:5,content:'',stars:[1,2,3,4,5],proofList:Object.keys(proofs).map(key=>({key,name:proofs[key]}))},
  unavailable(){
    this.setData({o:null,attachments:[],timeline:[],lost:true})
  },
  call(e){
    wx.makePhoneCall({phoneNumber:e.currentTarget.dataset.tel,fail:()=>{}})
  },
  remove(e){return this.run(async()=>{
    if(!await confirm('移除这张凭证？','移除后可以重新上传，原始记录保留供争议核实。'))return
    await post(this.path+'/attachments/remove',{id:e.currentTarget.dataset.id,round:this.data.o.round})
    await this.refresh()
  })},
  async load(seq){
    this.path='/orders/'+this.params.id
    let o
    try{o=order(await api(this.path))}
    catch(e){if([403,404].includes(e.status)&&seq===this.seq)return this.unavailable();throw e}
    if(seq!==this.seq)return
    const owner=o.viewer==='USER',runner=o.viewer==='RUNNER'
    const open=['ACCEPTED','IN_PROGRESS','WAIT_CONFIRM'].includes(o.status)
    const timeline=(o.timeline||[]).map(x=>({...x,time:fmt(x.created),who:roles[x.role]})).reverse()
    const attachments=(o.attachments||[]).map(x=>({...x,label:proofs[x.type],time:fmt(x.created,true)}))
    const stages=['PENDING','ACCEPTED','IN_PROGRESS','WAIT_CONFIRM','COMPLETED'],at=stages.indexOf(o.status)
    const steps=at<0?[]:['发布','接单','执行','确认','完成'].map((label,i)=>({label,done:i<=at}))
    const required=o.scene==='EXPRESS'?['PICKUP','DELIVERY']:['DELIVERY']
    const missing=required.filter(type=>!attachments.some(a=>a.type===type))
    const proofList=this.data.proofList.map(p=>({...p,locked:attachments.length+missing.length>=9&&!missing.includes(p.key)||attachments.length>=9}))
    this.setData({o,owner,runner,lost:false,steps,timeline,attachments,proofList,budget:o.extra.budget==null?'':yuan(o.extra.budget),
      canCancel:owner&&o.status==='PENDING'||runner&&o.status==='ACCEPTED',canProof:runner&&['ACCEPTED','IN_PROGRESS'].includes(o.status),
      canChat:!!o.runnerId,open})
  },
  act(e){return this.run(async()=>{
    const {action,title}=e.currentTarget.dataset,reason=this.data.reason
    if(action==='cancel'&&!reason.trim())return tip('请先填写原因')
    if(!await confirm(title,this.data.o.title))return
    try{await post(this.path+'/'+action,{reason,round:this.data.o.round})}
    catch(err){
      if(action==='accept'&&err.status===409){this.unavailable();return tip('订单已被接取或关闭，请返回大厅')}
      if(err.status===409)await this.refresh()
      if(err.status===403&&err.message.includes('认证')&&await confirm('请先完成跑腿员认证','现在前往认证？'))return nav('runner')
      throw err
    }
    if(action==='cancel'&&this.data.runner)return nav('hall',true)
    await this.refresh()
    tip(action==='confirm-completion'?'订单已完成，欢迎评价':'操作成功')
  })},
  proof(e){return this.run(async()=>{
    const round=this.data.o.round
    const image=await upload()
    if(!image)return
    await post(this.path+'/attachments',{round,type:e.currentTarget.dataset.type,image,remark:this.data.remark})
    this.setData({remark:''})
    await this.refresh()
  })},
  rate(e){this.setData({rating:e.currentTarget.dataset.value})},
  evaluate(){return this.run(async()=>{
    await post(this.path+'/evaluations',{rating:this.data.rating,content:this.data.content})
    await this.refresh()
  })}
}))
