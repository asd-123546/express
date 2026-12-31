const {api,put,page,fmt,kinds,nav,query}=require('../../utils/lib')
const inbox='/users/me/notifications'
Page(page('news',{
  data:{ann:false,unread:false,count:0,category:'',group:'',groups:[{id:'',name:'全部'},{id:'order',name:'订单'},{id:'system',name:'系统'},{id:'announcement',name:'公告'}],from:'',to:'',filters:[{id:'',name:'全部'}].concat(Object.keys(kinds).map(id=>({id,name:kinds[id]})))},
  init(p){this.setData({ann:p.tab==='1'})},
  async load(seq){
    const {count}=await api(inbox+'/unread-count')
    if(seq!==this.seq)return
    this.setData({count})
    await this.list(1,seq)
  },
  async list(pageNum,seq){
    const {ann,unread,category,from,to,group}=this.data
    const url=ann?'/announcements?'+query({pageNum,category,from,to}):inbox+'?'+query({pageNum,group,unread:unread?1:0})
    const result=await api(url)
    if(seq!==this.seq)return
    this.savePage(result,x=>({...x,label:kinds[x.category]||({ORDER:'订单',MESSAGE:'沟通',ANNOUNCEMENT:'公告',COMPLAINT:'反馈'})[x.type]||'系统',time:fmt(x.publishAt||x.created)}))
  },
  change(e){const d=e.currentTarget.dataset;this.setData({[d.key]:d.value,records:[]});this.refresh()},
  filterDate(e){this.input(e);this.refresh()},
  clearDate(){this.setData({from:'',to:''});this.refresh()},
  open(e){return this.run(async()=>{
    const x=this.data.records[e.currentTarget.dataset.index]
    if(this.data.ann)return nav('article?id='+x.id)
    await put(inbox+'/'+x.id+'/read')
    if(x.announcementId)return nav('article?id='+x.announcementId)
    if(x.complaintId)return nav('cases')
    if(x.type==='VERIFY')return nav('runner')
    if(x.type==='CREDIT')return nav('credit')
    if(x.type==='MESSAGE'&&x.round)return nav('chat?id='+x.orderId+'&round='+x.round)
    if(x.orderId)return nav('detail?id='+x.orderId)
    await this.refresh()
  })}
}))
