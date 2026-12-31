// 独立子进程、临时磁盘库、真实 HTTP。只允许工作进程使用父进程分配的测试目录。
import assert from 'node:assert/strict'
import {fork} from 'node:child_process'
import {once} from 'node:events'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempDisposableSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {application} from '../server/app.mjs'
import {random} from '../server/core.mjs'
import {checkSQL} from '../server/reconciliation.mjs'

if(process.send){
  const [{file,password}]=await once(process,'message')
  const {server}=await application({file,password,demo:true,quiet:true})
  process.once('disconnect',()=>server.close())
  server.listen(0,'127.0.0.1',()=>process.send(server.address().port))
}else{
  const tmp=mkdtempDisposableSync(join(tmpdir(),'qinghe-verify-'))
  const file=join(tmp.path,'demo.sqlite'),password=random()
  async function boot(work){
    const child=fork(new URL(import.meta.url),[],{windowsHide:true})
    const exited=once(child,'exit')
    try{
      const ready=once(child,'message',{signal:AbortSignal.timeout(15000)})
      child.send({file,password})
      const [port]=await Promise.race([ready,exited.then(()=>{throw Error('测试后端未启动')})])
      const api=token=>async(path,data,expected=200)=>{
        const response=await fetch('http://127.0.0.1:'+port+'/api'+path,{
          method:data?'POST':'GET',signal:AbortSignal.timeout(10000),
          headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
          body:JSON.stringify(data)
        })
        const result=await response.json()
        assert.equal(response.status,expected,path+' '+result.message)
        return result.data
      }
      const login=async account=>api((await api('')('/auth/demo',{account})).token)
      const admin=api((await api('')('/admin/auth/login',{username:'admin',password})).token)
      await work(await login(1),await login(2),admin)
    }finally{
      if(child.connected)child.disconnect()
      const [code]=await exited
      assert.equal(code,0,'测试后端退出异常')
    }
  }
  const proof='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
  let order,path
  try{
    await boot(async(a,b,admin)=>{
      order=await a('/orders',{requestId:random(),categoryId:1,title:'教材取件验收',description:'保持纸箱完整',
        pickup:'南门驿站',destination:'图书馆',phone:'13800000001',contact:'林同学',reward:'5.50',extra:{code:'TEST-9812'}})
      path='/orders/'+order.id
      await a('/admin/reconciliation',undefined,403)
      await b(path+'/accept',{})
      await b(path+'/start',{})
      await b(path+'/submit-completion',{},409)
      for(const type of ['PICKUP','DELIVERY']){
        const image=await b('/files/images',{data:proof})
        await b(path+'/attachments',{type,round:1,image:image.id})
      }
      await b(path+'/submit-completion',{})
      await a(path+'/confirm-completion',{})
      await a(path+'/confirm-completion',{},409)
      await a(path+'/evaluations',{rating:5})
      const result=await admin('/admin/reconciliation?no='+order.no)
      assert.equal(result.total,1)
      assert.equal(result.records[0].issue,null)
      assert(!JSON.stringify(result).includes('TEST-9812'))
      console.log('1. 真实 HTTP 发单、接单、上传两类凭证、确认与评价通过',order.no)
    })
    const sql=new DatabaseSync(file,{readOnly:true})
    try{
      const row=sql.prepare('SELECT * FROM ('+checkSQL+') WHERE id=?').get(order.id)
      assert.equal(row.status,'COMPLETED')
      assert.equal(row.issue,null)
      assert.equal(row.pickups,1)
      assert.equal(row.deliveries,1)
      assert.equal(row.billAmount,550)
      assert.equal(row.rating,5)
      assert.equal(sql.prepare('SELECT count(*) n FROM income WHERE orderId=?').get(order.id).n,1)
      const steps=sql.prepare('SELECT status FROM events WHERE orderId=? AND previous IS NOT status ORDER BY id').all(order.id)
      assert.deepEqual(steps.map(x=>x.status),['PENDING','ACCEPTED','IN_PROGRESS','WAIT_CONFIRM','COMPLETED'])
      assert.equal(sql.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
      assert.deepEqual(sql.prepare('PRAGMA foreign_key_check').all(),[])
      console.log('2. 服务进程已退出，独立只读查库确认 5 次状态记录、2 张凭证、1 笔 550 分账单、五星评价')
    }finally{sql.close()}
    await boot(async(a,b,admin)=>{
      const persisted=await a(path)
      assert.equal(persisted.no,order.no)
      assert.equal(persisted.evaluation.rating,5)
      assert.equal(persisted.status,'COMPLETED')
      assert((await b('/files/images/'+persisted.attachments[0].image)).url.endsWith(proof))
      assert.equal((await admin('/admin/reconciliation?result=issue')).total,0)
      console.log('3. 全新服务进程重新登录，订单、图片、评价及核验结果一致')
    })
    // 在隔离的未提交事务里模拟账单金额不符，验证核验 SQL 可以识别，并回滚。
    const sandbox=new DatabaseSync(file)
    try{
      sandbox.exec('BEGIN')
      sandbox.prepare('UPDATE income SET amount=amount+1 WHERE orderId=?').run(order.id)
      const query=sandbox.prepare('SELECT issue FROM ('+checkSQL+') WHERE id=?')
      assert.equal(query.get(order.id).issue,'账单与订单不一致')
      sandbox.exec('ROLLBACK')
      assert.equal(query.get(order.id).issue,null)
      console.log('4. 核验检出测试账单 1 分偏差，回滚后恢复一致')
    }finally{sandbox.close()}
  }finally{tmp.remove()}
}
