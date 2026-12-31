const {page,api,post,fmt,tip}=require('../../utils/lib')
Page(page('credit',{
  data:{user:{},content:'',selected:null},
  async load(seq){
    const user=await api('/users/me')
    if(seq!==this.seq)return
    this.setData({user})
    await this.list(1,seq)
  },
  async list(n,seq){
    const r=await api('/credits?pageNum='+n)
    if(seq===this.seq)this.savePage(r,x=>({...x,time:fmt(x.created),points:(x.delta>0?'+':'')+x.delta,
      canAppeal:x.delta<0&&!x.appeal,status:({PENDING:'等待复核',APPROVED:'已返还',REJECTED:'申诉驳回'})[x.appeal]}))
  },
  choose(e){this.setData({selected:e.currentTarget.dataset.id,content:''})},
  submit(){return this.run(async()=>{
    await post('/credits/'+this.data.selected+'/appeal',{content:this.data.content})
    this.setData({selected:null,content:''})
    await this.refresh()
    tip('申诉已提交')
  })}
}))
