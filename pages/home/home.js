const {api,badge,order,page}=require('../../utils/lib')

// 首页素材随代码包提供，不要求用户先登录或先开启本机服务。
const categories=[
  {id:1,scene:'EXPRESS',name:'代取快递'},
  {id:2,scene:'PURCHASE',name:'代买商品'},
  {id:3,scene:'DELIVERY',name:'代送物品'}
]
const examples=[
  {id:'express',category:'代取快递',scene:'EXPRESS',title:'北门驿站取两件快递',origin:'北门菜鸟驿站',dest:'图书馆东门',money:'¥5.00'},
  {id:'purchase',category:'代买商品',scene:'PURCHASE',title:'帮带一杯燕麦拿铁',origin:'北苑咖啡店',dest:'信息楼 A 区',money:'¥4.50'},
  {id:'delivery',category:'代送物品',scene:'DELIVERY',title:'送一份社团活动资料',origin:'大学生活动中心',dest:'教学楼一楼',money:'¥6.00'}
]
const guest={
  user:{nickname:'同学',campus:'校园跑腿服务',area:''},
  categories,active:[],notices:[],unread:0,notice:null,records:examples,guest:true,fallback:false
}
Page(page('home',{
  data:guest,
  interval:8000,
  async tick(){
    if(this.data.guest||this.checking)return
    const seq=this.seq,now=Date.now()
    let notices=this.data.notices.filter(a=>!a.expireAt||a.expireAt>now)
    // 只更新公告，避免轮播时重复加载推荐并写入曝光记录。
    if(now-this.lastCheck>=30000){
      this.checking=true
      try{notices=(await api('/announcements?pageSize=5')).records}
      catch(_){notices=[]}
      finally{this.checking=false}
      if(seq!==this.seq)return
      this.lastCheck=now
    }
    const index=notices.findIndex(x=>x.id===(this.data.notice||{}).id)
    this.setData({notices,notice:notices.length?notices[(index+1)%notices.length]:null})
  },
  async load(seq){
    if(!wx.getStorageSync('token')){
      this.setData(guest)
      badge(0)
      return
    }
    const home=await api('/home')
    if(seq!==this.seq)return
    const {user,categories,unread,notices,list,active}=home
    this.lastCheck=Date.now()
    badge(unread)
    this.setData({
      notices,active:active.map(order),guest:false,fallback:!!list.fallback,user,categories,unread,
      notice:notices[0]||null,records:list.records.map(order),
      empty:list.blockedReason||(user.phone?'暂时没有可接订单':'补充个人手机号后即可查看推荐')
    })
  }
}))
