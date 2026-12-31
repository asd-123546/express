const {page,api,fmt,kinds}=require('../../utils/lib')
Page(page('article',{data:{selected:null},async load(){
  const a=await api('/announcements/'+this.params.id)
  this.setData({selected:{...a,time:fmt(a.publishAt),expiry:fmt(a.expireAt)||'长期有效',label:kinds[a.category]}})
}}))
