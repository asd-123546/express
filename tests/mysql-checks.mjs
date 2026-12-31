import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {once} from 'node:events'
import {random} from '../server/core.mjs'
import {application} from '../server/app.mjs'

export async function mysqlChecks(mysql,backupDir,conn){
  const password=random()
  // 只操作临时实例，前一组测试生成的管理员口令不复用。
  const {hash}=await import('../server/core.mjs')
  await conn.execute("UPDATE admins SET passwordHash=? WHERE username='admin'",[hash(password)])
  async function run(work){
    const {server}=await application({mysql,backupDir,demo:true,quiet:true})
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    const base='http://127.0.0.1:'+server.address().port+'/api'
    const client=token=>async(path,data,method=data?'POST':'GET')=>{
      const response=await fetch(base+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(data)})
      const r=await response.json()
      assert.equal(response.status,200,path+' '+r.message)
      return r.data
    }
    try{
      assert.equal((await client('')('/config')).database,'mysql')
      const admin=client((await client('')('/admin/auth/login',{username:'admin',password})).token)
      const user=client((await client('')('/auth/demo',{account:1})).token)
      await work(admin,user)
    }finally{await new Promise(resolve=>server.close(resolve))}
  }
  let no
  await run(async (admin,user)=>{
    const r=await admin('/admin/reconciliation?result=issue')
    assert.equal(r.database.engine,'MySQL')
    assert.equal(r.total,0,JSON.stringify(r.records.slice(0,2)))
    for(const period of ['week','month'])assert((await admin('/admin/dashboard?period='+period)).total>0)
    for(const type of ['users','orders','income'])assert((await admin('/admin/export',{type})).rows.length)
    const settings=await admin('/admin/settings')
    await admin('/admin/settings',settings,'PUT')
    await user('/preferences',{categoryId:1,area:'北区'},'PUT')
    await user('/preferences',{categoryId:2,area:'南区'},'PUT')
    assert.equal((await user('/preferences')).categoryId,2)
    await admin('/admin/alerts')
    const order=await user('/orders',{requestId:random(),categoryId:2,title:'帮买一杯咖啡 ☕',description:'少糖',contact:'小林',
      phone:'13800000001',pickup:'北门',destination:'图书馆',extra:{item:'咖啡',quantity:1},reward:'5.50'})
    no=order.no
    const [[row]]=await conn.execute('SELECT reward FROM orders WHERE no=?',[no])
    assert.equal(row.reward,550)
    const saved=await admin('/admin/backup',{})
    const path=join(backupDir,saved.name)
    assert(existsSync(path))
    const dump=readFileSync(path,'utf8')
    assert(dump.includes(Buffer.from(no).toString('hex')))
    await conn.query('CREATE DATABASE qinghe_restore CHARACTER SET utf8mb4')
    await conn.query('USE qinghe_restore')
    await conn.query(dump)
    const [[restored]]=await conn.query('SELECT reward FROM orders WHERE no=?',[no])
    assert.equal(restored.reward,550)
    const [[sessions]]=await conn.query('SELECT count(*) n FROM sessions')
    assert.equal(sessions.n,0)
    await conn.query('USE qinghe_test')
  })
  await run(async(admin,user)=>{
    assert.equal((await admin('/admin/reconciliation?no='+no)).total,1)
    assert((await user('/orders/mine/published')).records.some(x=>x.no===no))
  })
  console.log('PASS MySQL 统计、导出、核验、参数、偏好、备份、独立连接查询和重启后读取')
}
