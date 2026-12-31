import {DatabaseSync} from 'node:sqlite'
import {fileURLToPath} from 'node:url'
import {existsSync} from 'node:fs'
import {counts,checkSQL} from '../server/reconciliation.mjs'

const mode=process.argv.includes('--campus')?'campus':'demo'
const name='data/'+mode+'.sqlite'
const file=fileURLToPath(new URL('../'+name,import.meta.url))
if(!existsSync(file)){
  console.error(name+' 尚未初始化。'+(mode==='demo'?'请先运行 demo.cmd。':'请先启动正式服务。'))
  process.exitCode=1
}else{
  const sql=new DatabaseSync(file,{readOnly:true})
  try{
    sql.exec('PRAGMA query_only=ON; PRAGMA busy_timeout=5000; BEGIN')
    const info=counts(sql)
    console.log('只读检查',name,'SQLite',info.version)
    console.log('业务表',info.tables,'用户',info.users,'订单',info.orders,'时间线事件',info.events,'有效账单',info.bills)
    const integrity=sql.prepare('PRAGMA integrity_check').get().integrity_check
    const fk=sql.prepare('PRAGMA foreign_key_check').all()
    const anomalies=sql.prepare('SELECT count(*) n FROM ('+checkSQL+') WHERE issue IS NOT NULL').get().n
    console.log('完整性',integrity,'外键异常',fk.length,'订单核验异常',anomalies)
    const no=process.argv.find(x=>x.startsWith('--no='))?.slice(5)
    const rows=sql.prepare('SELECT no,status,round,eventCount,pickups,deliveries,billStatus,billAmount,rating,issue FROM ('+
      checkSQL+') '+(no?'WHERE no=?':'ORDER BY issue IS NOT NULL DESC,created DESC,id DESC LIMIT 20')).all(...(no?[no]:[]))
    console.log(no?'指定订单':'最多显示 20 行，异常优先。金额单位为分。')
    console.table(rows)
    if(no&&!rows.length)console.error('未找到指定编号')
    if(integrity!=='ok'||fk.length||anomalies||(no&&!rows.length))process.exitCode=1
    sql.exec('COMMIT')
  }finally{sql.close()}
}
