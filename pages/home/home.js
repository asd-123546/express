const {api,order,page}=require('../../utils/lib')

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
  categories,active:[],notices:[],unread:0,notice:null,records:examples,guest:true
}
Page(page('home',{
  data:guest,
  interval:8000,
  tick(){
    const notices=this.data.notices||[]
    if(notices.length>1)this.setData({notice:notices[(notices.findIndex(x=>x.id===this.data.notice.id)+1)%notices.length]})
  },
  async load(seq){
    if(!wx.getStorageSync('token')){
      this.setData(guest)
      return
    }
    const [user,available,count,news,list,mine,taken]=await Promise.all([
      '/users/me','/categories','/users/me/notifications/unread-count',
      '/announcements?pageSize=5','/orders/recommendations?pageSize=3',
      '/orders/mine/published?active=1&pageSize=2','/orders/mine/accepted?active=1&pageSize=2'
    ].map(path=>api(path)))
    if(seq!==this.seq)return
    this.setData({
      notices:news.records,active:mine.records.concat(taken.records).map(order),guest:false,user,categories:available,unread:count.count,
      notice:news.records[0]||null,records:list.records.map(order),
      empty:user.phone?'暂时没有可接订单':'补充个人手机号后即可查看推荐'
    })
  }
}))
