const {api,post,page,resume}=require('../../utils/lib')
Page(page('login',{
  data:{accounts:['林小满','陈一舟','许知夏','周新雨（待认证）'],demo:false,ready:false},
  async load(){
    if(wx.getStorageSync('token')){
      await api('/users/me')
      return resume()
    }
    this.setData({ready:false})
    const config=await api('/config')
    if(config.backend!=='spring-boot'||config.database!=='mysql')throw Error('服务配置不匹配，请核对连接地址')
    this.setData({demo:config.demo,ready:true,database:'MySQL'})
  },
  login(e){return this.run(async()=>{
    const account=e.currentTarget.dataset.account
    let result
    if(account)result=await post('/auth/demo',{account})
    else{
      const code=await new Promise((resolve,reject)=>wx.login({success:r=>r.code?resolve(r.code):reject(Error('微信登录失败')),fail:()=>reject(Error('请在微信中登录'))}))
      result=await post('/auth/wechat-login',{code})
    }
    wx.setStorageSync('token',result.token)
    resume()
  })}
}))
