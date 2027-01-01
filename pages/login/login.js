const {api,post,page,resume,clearImageCache}=require('../../utils/lib')
const {demoAccounts,demoLogin,appId}=require('../../utils/config')
Page(page('login',{
  data:{accounts:demoAccounts||[],demo:false,ready:false},
  async load(){
    if(wx.getStorageSync('token')){
      await api('/users/me')
      return resume()
    }
    this.setData({ready:false})
    const config=await api('/config')
    if(config.backend!=='spring-boot'||config.database!=='mysql')throw Error('服务配置不匹配，请核对连接地址')
    if(appId&&(config.demo!==false||config.appId!==appId))throw Error('服务环境或小程序身份不匹配')
    this.setData({demo:config.demo,ready:true,database:'MySQL'})
  },
  login(e){return this.run(async()=>{
    const account=e.currentTarget.dataset.account
    let result
    if(!this.data.ready)return
    if(this.data.demo&&demoLogin&&account)result=await post(demoLogin,{account})
    else{
      const code=await new Promise((resolve,reject)=>wx.login({success:r=>r.code?resolve(r.code):reject(Error('微信登录失败')),fail:()=>reject(Error('请在微信中登录'))}))
      result=await post('/auth/wechat-login',{code})
    }
    clearImageCache()
    wx.setStorageSync('token',result.token)
    resume()
  })}
}))
