// 仅限本地开发。正式构建由 scripts/wechat-release.mjs 生成独立配置。
const env=typeof wx!=='undefined'&&wx.getAccountInfoSync&&wx.getAccountInfoSync().miniProgram.envVersion
module.exports={
  baseURL:env==='trial'||env==='release'?'':'http://127.0.0.1:8787/api',
  demoAccounts:['林小满','陈一舟','许知夏','周新雨（待认证）'],
  demoLogin:'/auth/demo',
  connectionHint:'请检查 MySQL 配置，启动后端后重试'
}
