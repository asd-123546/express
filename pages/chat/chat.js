const {api,post,page,fmt,upload,tip}=require('../../utils/lib')
const {baseURL}=require('../../utils/config')
Page(page('chat',{
  data:{content:'',open:false,invalid:false,empty:'还没有消息，发一句问候吧'},
  interval:5000,
  init(p){this.path='/orders/'+p.id;this.round=p.round===undefined?null:Number(p.round)},
  leave(){
    const socket=this.socket
    this.socket=null
    if(socket)socket.close({fail:()=>{}})
  },
  connect(){
    if(!wx.connectSocket||!this.visible||!this.data.open||this.socket)return
    const token=wx.getStorageSync('token')
    if(!token)return
    const socket=wx.connectSocket({url:baseURL.replace(/^http/,'ws')+'/socket',
      header:{Authorization:'Bearer '+token},complete:()=>{}})
    if(!socket)return
    this.socket=socket
    socket.onMessage(e=>{
      if(this.socket!==socket||!this.visible||token!==wx.getStorageSync('token'))return
      let event
      try{event=JSON.parse(e.data)}catch(_){return}
      if(event.event==='ready'||(event.event==='message'&&this.path==='/orders/'+event.orderId))this.tick()
    })
    const reset=()=>{if(this.socket===socket)this.socket=null}
    socket.onClose(reset)
    socket.onError(reset)
  },
  invalidate(){
    this.leave()
    this.seq++
    this.setData({records:[],content:'',invalid:true,open:false,loading:false,hasMore:false})
  },
  async load(seq){
    if(this.data.invalid)return
    try{
      if(!this.uid)this.uid=(await api('/users/me')).id
      if(this.round===null)this.round=(await api(this.path)).round
      await this.list(1,seq)
      if(seq===this.seq){
        if(this.data.open)this.connect()
        else this.leave()
      }
    }catch(e){if([403,409].includes(e.status))return this.invalidate();throw e}
  },
  async list(pageNum,seq){
    const r=await api(this.path+'/messages?round='+this.round+'&pageNum='+pageNum)
    if(seq!==this.seq)return
    const rows=r.records.reverse().map(x=>({...x,time:fmt(x.created),mine:x.sender===this.uid}))
    const records=pageNum===1?rows:rows.filter(x=>!this.data.records.some(y=>y.id===x.id)).concat(this.data.records)
    this.setData({records,pageNum,hasMore:records.length<r.total,newer:pageNum>1&&!!this.data.newer,open:r.open,error:''})
  },
  async tick(){
    if(this.polling||!this.data.open||this.data.invalid)return
    this.polling=true
    try{
      const seq=this.seq
      const r=await api(this.path+'/messages?round='+this.round+'&pageSize=1')
      if(seq!==this.seq||this.busy)return
      const changed=(r.records[0]||{}).id!==(this.data.records.slice(-1)[0]||{}).id
      if(!r.open||this.data.error||(changed&&this.data.pageNum===1))await this.load(++this.seq)
      else if(changed)this.setData({newer:true})
      this.connect()
    }catch(e){
      if([403,409].includes(e.status))this.invalidate()
      else this.setData({error:e.message})
    }finally{this.polling=false}
  },
  send(e){return this.run(async()=>{
    const round=this.round,content=this.data.content
    if(!this.data.open)return
    const image=e.currentTarget.dataset.photo?await upload():null
    if(!image&&e.currentTarget.dataset.photo)return
    if(!content.trim()&&!image)return tip('请输入消息')
    if(!this.data.open||this.data.invalid)return tip('沟通已结束，消息未发送')
    try{
      await post(this.path+'/messages',{round,content,image})
      this.setData({content:''})
      await this.refresh()
    }catch(err){
      if(err.status===403)this.invalidate()
      else if(err.status===409){
        if(err.message.includes('已结束')){
          this.setData({content:'',open:false})
          await this.refresh()
        }else this.invalidate()
      }
      throw err
    }
  })}
}))
