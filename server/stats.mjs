import { range,choice } from './core.mjs'

export async function dashboard({db,q}){
  const args=range(q)
  const period=choice(q.period||'day',['day','week','month'])
  const where=' WHERE created>=? AND created<?'
  const trend=async table=>{
    const moment='FROM_UNIXTIME(created/1000)'
    const mysqlBucket=period==='week'?
      "DATE_FORMAT(DATE_SUB("+moment+", INTERVAL WEEKDAY("+moment+") DAY),'%Y-%m-%d')":
      "DATE_FORMAT("+moment+",'"+(period==='month'?'%Y-%m':'%Y-%m-%d')+"')"
    const bucket=db.dialect==='mysql'?mysqlBucket:period==='week'?"date(created/1000,'unixepoch','+8 hours','-6 days','weekday 1')":
      "strftime('"+(period==='day'?'%Y-%m-%d':'%Y-%m')+"',created/1000,'unixepoch','+8 hours')"
    return await db.all('SELECT '+bucket+' label,count(*) count FROM '+table+where+' GROUP BY label ORDER BY label',...args)
  }
  const group=async col=>await db.all('SELECT '+col+' label,count(*) count FROM orders'+where+' GROUP BY '+col+' ORDER BY count DESC',...args)
  const status=await group('status'),total=status.reduce((n,x)=>n+x.count,0)
  const counts=Object.fromEntries(status.map(s=>[s.label,s.count]))
  const rate=s=>total?Math.round((counts[s]||0)*1000/total)/10:null
  const users=await db.one('SELECT count(*) total,coalesce(sum(enabled),0) enabled FROM users')
  const income=await db.one("SELECT count(*) count,coalesce(sum(amount),0) amount FROM income WHERE status='VALID' AND completed>=? AND completed<?",...args)
  const ranking=await db.all(`SELECT actor id,u.nickname,count(*) accepted,
    sum(CASE WHEN o.status='COMPLETED' AND o.runnerId=e.actor AND e.id=(SELECT max(id) FROM events WHERE orderId=o.id AND status='ACCEPTED' AND previous='PENDING') THEN 1 ELSE 0 END) completed
    FROM events e JOIN users u ON u.id=e.actor JOIN orders o ON o.id=e.orderId
    WHERE e.status='ACCEPTED' AND e.previous='PENDING' AND e.created>=? AND e.created<?
    GROUP BY actor ORDER BY accepted DESC,completed DESC,actor LIMIT 10`,...args)
  return {total,counts,status,users,income,ranking,category:(await group('category')).map(x=>({...x,percent:Math.round(x.count*1000/total)/10})),
    trend:await trend('orders'),growth:await trend('users'),rates:{completed:rate('COMPLETED'),cancelled:rate('CANCELLED')}}
}
