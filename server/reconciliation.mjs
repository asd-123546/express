import {readFileSync} from 'node:fs'
import {choice,str} from './core.mjs'

// 接口与本机只读工具共用一份核验 SQL，调用者无法选择表名或传入 SQL。
export const checkSQL=readFileSync(new URL('../database/order-check.sql',import.meta.url),'utf8').trim().replace(/;$/,'')
const mysqlCheck=readFileSync(new URL('../database/mysql/02-order-check.sql',import.meta.url),'utf8').trim().replace(/;$/,'')
export function counts(sql){
  return sql.prepare(`SELECT sqlite_version() AS version,
    (SELECT count(*) FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%') AS tables,
    (SELECT count(*) FROM users) AS users,(SELECT count(*) FROM orders) AS orders,
    (SELECT count(*) FROM events) AS events,(SELECT count(*) FROM income WHERE status='VALID') AS bills`).get()
}
export async function reconciliation({db,q}){
  const args=[]
  const isMysql=db.dialect==='mysql'
  const sql=isMysql?mysqlCheck:checkSQL
  let query='SELECT * FROM ('+sql+') AS checked WHERE 1=1'
  if(q.no){query+=' AND no=?';args.push(str(q.no,'订单编号',60))}
  if(q.result)query+=choice(q.result,['issue','ok'])==='issue'?' AND issue IS NOT NULL':' AND issue IS NULL'
  const database=isMysql?await db.one(`SELECT 'MySQL' engine,VERSION() AS version,
    (SELECT count(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_type='BASE TABLE') AS tables,
    (SELECT count(*) FROM users) AS users,(SELECT count(*) FROM orders) AS orders,
    (SELECT count(*) FROM events) AS events,(SELECT count(*) FROM income WHERE status='VALID') AS bills`):{engine:'SQLite',...counts(db.sql)}
  return {...await db.page(query,args,q,'created DESC,id DESC'),database}
}
