import {mkdirSync,existsSync,readFileSync,writeFileSync} from 'node:fs'
import {random} from './core.mjs'
import {application} from './app.mjs'

const useMySQL=process.argv.includes('--mysql')
if(useMySQL&&existsSync('.env.mysql'))process.loadEnvFile('.env.mysql')
if(existsSync('.env'))process.loadEnvFile('.env')
const demo=process.argv.includes('--demo'),port=Number(process.env.PORT||8787)
mkdirSync('data',{recursive:true})
let password=process.env.ADMIN_PASSWORD
if(demo){
  const file='data/demo-admin.txt'
  if(!existsSync(file))writeFileSync(file,random().slice(0,14),{mode:0o600})
  password=readFileSync(file,'utf8').trim()
}
let server
try{
  const mysql=useMySQL?(await import('./mysql.mjs')).mysqlOptions(demo):null
  const instance=await application({demo,password,mysql,file:demo?'data/demo.sqlite':'data/campus.sqlite',
    appId:process.env.WX_APP_ID,secret:process.env.WX_APP_SECRET})
  server=instance.server
  console.log('数据库',mysql?'MySQL '+mysql.database:'SQLite')
}catch(error){
  const msg={ER_ACCESS_DENIED_ERROR:'MySQL 账号或密码不正确，请核对 .env.mysql',ER_BAD_DB_ERROR:'找不到 MySQL 数据库，请先在 Navicat 建库并导入 01-schema.sql',ECONNREFUSED:'无法连接 MySQL，请核对服务、地址和端口',ERR_MODULE_NOT_FOUND:'请先运行 npm ci 安装数据库驱动'}
  msg.PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED='请在 .env.mysql 设置可信的 MYSQL_SERVER_PUBLIC_KEY 或 MYSQL_SSL_CA，详见 database/mysql/README.md'
  console.error(msg[error.code]||(error.status?error.message:'数据库启动失败 '+(error.code||error.name)))
  process.exit(1)
}
server.on('error',e=>{server.close();console.error(e.code==='EADDRINUSE'?'端口已被占用，请检查已启动的服务或设置 PORT。':e.message);process.exitCode=1})
server.listen(port,demo?'127.0.0.1':process.env.HOST||'127.0.0.1',()=>{
  console.log('青禾校园跑腿  http://127.0.0.1:'+port+'/admin/')
  if(demo)console.log('本机演示  http://127.0.0.1:'+port+'/\n管理账号 admin   初始密码见 data/demo-admin.txt（修改后以新密码为准）')
})
