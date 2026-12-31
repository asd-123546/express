const {api,post,page,fmt,tip,problems,caseStates,upload}=require('../../utils/lib')
Page(page('cases',{
  data:{orderId:'',types:Object.keys(problems).map(id=>({id,name:problems[id]})),type:'DELAY',description:'',imageId:null},
  init(p){this.setData({orderId:p.id||''})},
  load(){return this.list(1)},
  async list(n){this.savePage(await api('/complaints/mine?pageNum='+n),x=>({...x,label:problems[x.type],state:caseStates[x.status],time:fmt(x.created),when:fmt(x.handled)}))},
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
