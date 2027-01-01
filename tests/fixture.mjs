// 仅供临时 MySQL 实例的测试用例使用。应用和测试不共享连接配置。
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import mysql from 'mysql2/promise'

export const random=()=>randomBytes(32).toString('hex')

export async function fixture(opts){
  assert.equal(opts.host,'127.0.0.1')
  assert.equal(opts.user,'qinghe_test')
  assert(Number.isInteger(opts.port)&&opts.port>0&&opts.port!==3306)
  assert(['qinghe_test','qinghe_regression','qinghe_demo','qinghe_flows','qinghe_release'].includes(opts.database))
  const connection=await mysql.createConnection({...opts,charset:'utf8mb4',decimalNumbers:true,timezone:'+08:00'})
  const all=async(sql,...values)=>(await connection.execute(sql,values))[0]
  return {all,one:async(...args)=>(await all(...args))[0],run:all,close:()=>connection.end()}
}
