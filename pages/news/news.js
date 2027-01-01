const {api,put,page,fmt,kinds,query,badge,nav}=require('../../utils/lib')
const inbox='/users/me/notifications'
const format=x=>({...x,label:kinds[x.category]||({ORDER:'订单',MESSAGE:'沟通',ANNOUNCEMENT:'公告',COMPLAINT:'反馈'})[x.type]||'系统',time:fmt(x.publishAt||x.created)})
function target(x){
  if(x.announcementId)return 'article?id='+x.announcementId
  if(x.complaintId)return 'cases?caseId='+x.complaintId
  if(x.type==='VERIFY')return 'runner'
  if(x.type==='CREDIT')return 'credit'
  if(x.type==='MESSAGE'&&x.round)return 'chat?id='+x.orderId+'&round='+x.round
  return x.orderId?'detail?id='+x.orderId:''
}
Page(page('news',{
  data:{selected:null,newer:false,ann:false,unread:false,count:0,category:'',group:'',groups:[{id:'',name:'全部'},{id:'order',name:'订单'},{id:'system',name:'系统'},{id:'announcement',name:'公告'}],from:'',to:'',filters:[{id:'',name:'全部'}].concat(Object.keys(kinds).map(id=>({id,name:kinds[id]})))},
  init(p){this.setData({ann:p.tab==='1',selected:null})},
  async tick(){
    if(this.polling)return
    const {category,from,to,pageNum,records,total}=this.data,seq=this.seq
    this.polling=true
    try{
      // 首页、通知页和原生角标共用同一读数。读历史时保留当前位置。
      const count=await badge()
      if(seq!==this.seq||this.busy)return
      if(typeof count==='number'&&count!==this.data.count){
        this.setData({count})
        if(!this.data.ann){
          if(this.data.pageNum>1||this.data.selected)this.setData({newer:true})
          else await this.list(1,seq)
        }
      }
      if(!this.data.ann||this.data.error)return
      const result=await api('/announcements?'+query({pageNum:1,category,from,to}))
      if(seq!==this.seq||this.busy||pageNum!==this.data.pageNum)return
      const expired=records.some(x=>x.expireAt&&x.expireAt<=Date.now())
      const changed=result.records.some((a,i)=>{
        const old=records[i]
        return !old||['id','title','category','publishAt','top','expireAt'].some(k=>a[k]!==old[k])
      })
      if(total!==result.total||changed||expired)this.savePage(result,format)
    }catch(e){
      if(seq===this.seq&&!this.busy)this.setData(this.data.ann?{records:[],hasMore:false,error:e.message}:{newer:true,error:e.message})
    }finally{this.polling=false}
  },
  async load(seq){
    const {count}=await api(inbox+'/unread-count')
    if(seq!==this.seq)return
    this.setData({count,newer:false})
    badge(count)
    await this.list(1,seq)
  },
  async list(pageNum,seq){
    const {ann,unread,category,from,to,group}=this.data
    const url=ann?'/announcements?'+query({pageNum,category,from,to}):inbox+'?'+query({pageNum,group,unread:unread?1:0})
    const result=await api(url)
    if(seq!==this.seq)return
    this.savePage(result,format)
  },
  resetList(patch){
    this.setData({...patch,selected:null,records:[],hasMore:false})
    return this.refresh()
  },
  change(e){const d=e.currentTarget.dataset;return this.resetList({[d.key]:d.value})},
  filterDate(e){return this.resetList({[e.currentTarget.dataset.key]:e.detail.value})},
  showLatest(){return this.resetList({newer:false})},
  clearDate(){return this.resetList({from:'',to:''})},
  closeNote(){this.setData({selected:null})},
  open(e){return this.run(async()=>{
    const seq=this.seq,x=this.data.records[e.currentTarget.dataset.index]
    if(!x)return
    if(this.data.ann)return nav('article?id='+x.id)
    const note=await api(inbox+'/'+x.id)
    if(seq!==this.seq)return
    if(!note.readAt)await put(inbox+'/'+x.id+'/read')
    if(seq!==this.seq)return
    this.setData({selected:{...format(note),target:target(note)}})
    if(wx.pageScrollTo)wx.pageScrollTo({scrollTop:0,duration:180})
    await this.refresh()
  })}
}))
