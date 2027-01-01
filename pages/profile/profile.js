const {api,page,post,nav,confirm,yuan,imageSource,clearImageCache}=require('../../utils/lib')
Page(page('profile',{
  data:{user:{},links:[{icon:'mine',text:'我的订单',url:'mine'},{icon:'hall',text:'推荐偏好',url:'prefs'},{icon:'income',text:'收入账单',url:'income'},{icon:'pin',text:'常用地址',url:'address'},{icon:'bell',text:'消息中心与校园公告',url:'news'},{icon:'cases',text:'我的投诉',url:'cases'}]},
  async load(seq){
    const user=await api('/users/me')
    if(seq!==this.seq)return
    const summary=user.canViewIncome?await api('/users/me/income/summary'):{month:{amount:0,count:0}}
    const avatar=user.avatar?await imageSource(user.avatar,'avatar'):''
    if(seq!==this.seq)return
    this.setData({user,verification:({NONE:'申请认证',PENDING:'审核中',APPROVED:'已认证',REJECTED:'重新申请'})[user.verification],initial:user.nickname[0],amount:yuan(summary.month.amount),count:summary.month.count,avatar})
  },
  logout(){return this.run(async()=>{
    if(await confirm('确定退出当前账号？')){
      const token=wx.getStorageSync('token')
      try{await post('/auth/logout')}
      finally{
        if(token===wx.getStorageSync('token')){
          clearImageCache()
          wx.removeStorageSync('token')
          nav('login',true)
        }
      }
    }
  })}
}))
