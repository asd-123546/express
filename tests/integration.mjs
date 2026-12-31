import {strict as assert} from 'node:assert'
import {once} from 'node:events'
import {backup,DatabaseSync} from 'node:sqlite'
import {mkdtempSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {application} from '../server/app.mjs'
import {random} from '../server/core.mjs'

// 使用本地替身模拟微信的成功、错误响应，不将测试参数发往网络。
const client=globalThis.fetch
const root=mkdtempSync(join(tmpdir(),'qinghe-test-'))
const config={file:join(root,'test.sqlite'),password:random(),appId:'test-app',secret:random(),quiet:true}
globalThis.fetch=async url=>{
  const address=new URL(url)
  assert.equal(address.origin,'https://api.weixin.qq.com')
  assert.equal(address.pathname,'/sns/jscode2session')
  assert.equal(address.searchParams.get('secret'),config.secret)
  assert.equal(address.searchParams.get('appid'),config.appId)
  return Response.json(address.searchParams.get('js_code')==='valid'?{openid:'same-account',session_key:'sensitive'}:{errcode:40029})
}
const {db,server}=await application(config)
server.listen(0,'127.0.0.1')
await once(server,'listening')
const base='http://127.0.0.1:'+server.address().port
const send=async (path,data,status,token)=>{
 const res=await client(base+path,{method:data?'POST':'GET',body:data?JSON.stringify(data):undefined,headers:{'content-type':'application/json',authorization:'Bearer '+token}})
 const message=await res.text()
 assert.equal(res.status,status,path+' '+message.slice(0,100))
 assert(!message.includes(config.secret)&&!message.includes('same-account')&&!message.includes('sensitive'))
 return JSON.parse(message).data
}
try{
 await send('/api/auth/demo',{account:1},404)
 await send('/preview/',null,404)
 await send('/api/auth/wechat-login',{code:''},400)
 await send('/api/auth/wechat-login',{code:'invalid'},401)
 const first=await send('/api/auth/wechat-login',{code:'valid'},200)
 const second=await send('/api/auth/wechat-login',{code:'valid'},200)
 assert.equal(first.user.id,second.user.id)
 assert.notEqual(first.token,second.token)
 assert.equal(db.one('SELECT count(*) n FROM users').n,1)
 assert.equal(db.one('SELECT count(*) n FROM orders').n,0)
 db.run('UPDATE sessions SET expires=0')
 await send('/api/users/me',null,401,first.token)
 console.log('PASS 正式环境隔离，模拟微信凭证、重复登录与过期会话')
 for(let i=0;i<6;i++)await send('/api/admin/auth/login',{username:'admin',password:'wrong'},401)
 await send('/api/admin/auth/login',{username:'admin',password:'wrong'},429)
 console.log('PASS 管理员失败次数限制')
 const copy=join(root,'copy.sqlite')
 await backup(db.sql,copy)
 const restored=new DatabaseSync(copy)
 assert.equal(restored.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
 assert.equal(restored.prepare('SELECT count(*) n FROM users').get().n,1)
 restored.close()
 console.log('PASS 在线备份与独立数据库重开校验')
}finally{
 globalThis.fetch=client
 server.close()
 await once(server,'close')
}
const reopened=await application({...config,password:undefined})
assert.equal(reopened.db.one('SELECT count(*) n FROM users').n,1)
reopened.server.close()
console.log('PASS 重启后用户持久化')
