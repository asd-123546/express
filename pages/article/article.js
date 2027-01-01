const {page,api,fmt,kinds}=require('../../utils/lib')
Page(page('article',{
  data:{selected:null},
  interval:30000,
  leave(){
    clearTimeout(this.expiry)
    this.setData({selected:null})
  },
  async load(seq){
    this.leave()
    await this.readArticle(seq)
  },
  async readArticle(seq){
    const a=await api('/announcements/'+this.params.id)
    if(seq!==this.seq)return
    this.setData({selected:{...a,time:fmt(a.publishAt),expiry:fmt(a.expireAt)||'长期有效',label:kinds[a.category]}})
    clearTimeout(this.expiry)
    if(a.expireAt){
      // 服务端定时校验状态，本地在有效期结束时立即收起正文。
      const left=a.expireAt-Date.now()
      if(left>0&&left<=60000)this.expiry=setTimeout(()=>{if(this.visible)this.refresh()},left+50)
    }
  },
  async tick(){
    if(!this.data.selected||this.polling)return
    this.polling=true
    const seq=this.seq
    try{await this.readArticle(seq)}
    catch(e){if(seq===this.seq)this.setData({selected:null,error:e.message})}
    finally{this.polling=false}
  }
}))
