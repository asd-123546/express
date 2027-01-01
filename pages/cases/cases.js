const {api,post,page,fmt,tip,problems,caseStates,upload}=require('../../utils/lib')
Page(page('cases',{
  data:{caseId:'',orderId:'',types:Object.keys(problems).map(id=>({id,name:problems[id]})),type:'DELAY',description:'',imageId:null},
  init(p){this.setData({orderId:p.id||'',caseId:p.caseId||''})},
  load(seq){return this.list(1,seq)},
  async list(n,seq){
    const id=this.data.caseId
    const result=id?{pageNum:1,total:1,records:[await api('/complaints/mine/'+id)]}:await api('/complaints/mine?pageNum='+n)
    if(seq!==this.seq)return
    this.savePage(result,x=>({...x,label:problems[x.type],state:caseStates[x.status],time:fmt(x.created),when:fmt(x.handled),
      progress:(x.progress||[]).map(step=>({...step,time:fmt(step.created),state:caseStates[step.status]}))}))
  },
  showAll(){
    this.setData({caseId:'',records:[],hasMore:false})
    return this.refresh()
  },
  select(e){this.setData({type:e.currentTarget.dataset.id})},
  attach(){return this.run(async()=>{const imageId=await upload();if(imageId)this.setData({imageId})})},
  submit(){return this.run(async()=>{
    const {orderId,type,description,imageId}=this.data
    await post('/orders/'+orderId+'/complaints',{round:this.params.round,type,description,image:imageId})
    this.setData({orderId:'',imageId:null,description:''})
    await this.refresh()
    tip('投诉已提交')
  })}
}))
