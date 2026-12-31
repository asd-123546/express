const {api,page,put,upload,tip,imageSource}=require('../../utils/lib')
Page(page('edit',{
  data:{nickname:'',phone:'',campus:'',area:'',avatar:null},
  async load(){
    const u=await api('/users/me')
    this.setData({...u,avatarURL:u.avatar?await imageSource(u.avatar,'avatar'):''})
  },
  choose(){return this.run(async()=>{
    const avatar=await upload()
    if(avatar)this.setData({avatar,avatarURL:await imageSource(avatar,'avatar')})
  })},
  save(){return this.run(async()=>{
    const {nickname,phone,campus,area,avatar}=this.data
    await put('/users/me',{nickname,phone,campus,area,avatar})
    wx.navigateBack()
    tip('资料已更新')
  })}
}))
