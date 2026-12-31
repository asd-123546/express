import {defaults,settings} from './policy.mjs'
import { pagination } from './core.mjs'

export function score(o,profile,now){
  const {campus,area,counts,max,active,average}=profile
  const region=!campus||!o.campus?60:campus!==o.campus?30:!area||!o.area?60:area===o.area?100:70
  const preference=profile.categoryId?(o.categoryId===profile.categoryId?100:30):max?(counts[o.categoryId]||0)*100/max:60
  const left=(o.expected-now)/60000
  const possible=!o.expected?60:left>60?100:left>=30?80:left>=15?60:left>=5?30:0
  const time=Math.max(0,possible-active*10)
  const delta=Math.abs(o.reward-average)
  const reward=o.reward==null||average==null?60:delta<=average*.2?100:delta<=average*.5?70:40
  const age=(now-o.created)/60000
  const fresh=age<=5?100:age<=15?85:age<=30?65:age<=60?40:20
  const reasons=[]
  if(region>=70)reasons.push(region===100?'同校区同区域':'同校区')
  if(preference>=80)reasons.push(profile.categoryId?'偏好类型':'常接类型')
  if(time>=80)reasons.push('时间充裕')
  if(reward===100)reasons.push('报酬符合历史偏好')
  if(fresh>=85)reasons.push('刚刚发布')
  if(!reasons.length)reasons.push(possible<60?'注意剩余时间':'综合匹配')
  const factors={region,preference,time,reward,fresh},weights=profile.weights||defaults
  const parts=Object.keys(factors).map(k=>({key:k,raw:factors[k],weight:weights[k],value:Math.round(factors[k]*weights[k])/100}))
  return {...o,score:Math.round(parts.reduce((v,p)=>v+p.raw*p.weight,0))/100,factors,reasons,parts}
}

export async function recommend({db,user,uid,q,now},query,args){
  const [pageNum,pageSize]=pagination(q)
  const candidates=user.phone?await db.all(query+' ORDER BY created DESC,id DESC LIMIT 500',...args):[]
  let results=candidates,fallback=false
  try{
    const history=await db.all("SELECT categoryId,count(*) n FROM orders WHERE runnerId=? AND status='COMPLETED' GROUP BY categoryId",uid)
    const pref=await db.one('SELECT * FROM preferences WHERE id=?',uid)||{}
    const profile={campus:pref.campus||user.campus,area:pref.area||user.area,categoryId:pref.categoryId,weights:await settings(db),
      counts:Object.fromEntries(history.map(x=>[x.categoryId,x.n])),max:Math.max(0,...history.map(x=>x.n)),
      active:(await db.one("SELECT count(*) n FROM orders WHERE runnerId=? AND status='IN_PROGRESS'",uid)).n,
      average:(await db.one("SELECT avg(reward) n FROM orders WHERE runnerId=? AND status='COMPLETED'",uid)).n}
    results=candidates.map(o=>score(o,profile,now)).sort((a,b)=>b.score-a.score||b.created-a.created||b.id-a.id)
  }catch(e){
    console.warn('推荐暂不可用，按发布时间排序',e.name)
    fallback=true
  }
  return {records:results.slice((pageNum-1)*pageSize,pageNum*pageSize),total:results.length,pageNum,pageSize,fallback}
}
