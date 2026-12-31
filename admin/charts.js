const palette=['#1b9670','#f4b354','#658ee4','#9274d1','#e4785d','#95aa9c']
const svgPaths={
 dashboard:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 users:'M3 21v-2a6 6 0 0112 0v2M13 7a4 4 0 11-8 0 4 4 0 118 0M16 4q6 3 0 7m2 3q4 1 3 7',
 orders:'M6 4h12a2 2 0 012 2v15l-4-2-4 2-4-2-4 2V6a2 2 0 012-2zM8 9h8M8 14h5',
 categories:'M4 4h6v6H4zM14 7a3 3 0 106 0 3 3 0 10-6 0M4 17a3 3 0 106 0 3 3 0 10-6 0M14 14h6v6h-6z',
 complaints:'M12 3l9 3v5q0 7-9 11Q3 18 3 11V6zM12 8v5M12 16v.3',
 announcements:'M3 9h4l13-6v17L7 15H3zM7 15l2 6h4l-2-4M7 9v6',
 audit:'M4 6a10 10 0 11-1 10M4 2v5h5M12 7v6l4 2',
 time:'M3 12a9 9 0 1018 0 9 9 0 10-18 0M12 7v6l4 2',
 done:'M3 12a9 9 0 1018 0 9 9 0 10-18 0M7 12l3 3 7-7'
}
function icon(name,size=19){
 return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="'+svgPaths[name]+'"/></svg>'
}
function series(data,period){
 if(!data.length)return []
 const values=new Map(data.map(x=>[x.label,x.count]))
 const fullDate=label=>label.length===7?label+'-01':label
 const start=filters.from||fullDate(data[0].label),end=filters.to||fullDate(data.at(-1).label)
 const t=new Date(start+'T00:00:00Z')
 if(period==='month')t.setUTCDate(1)
 if(period==='week')t.setUTCDate(t.getUTCDate()-(t.getUTCDay()+6)%7)
 const output=[]
 while(t.toISOString().slice(0,10)<=end&&output.length<=366){
   const label=t.toISOString().slice(0,period==='month'?7:10)
   output.push({label,count:values.get(label)||0})
   if(period==='month')t.setUTCMonth(t.getUTCMonth()+1)
   else t.setUTCDate(t.getUTCDate()+(period==='week'?7:1))
 }
 return output.length>366||!output.length?data:output
}
function trend(data,key,unit){
 const pairs=series(data,filters.period)
 if(!pairs.length)return empty()
 const width=key==='orders'?570:310,dx=(width-55)/Math.max(1,pairs.length-1)
 const top=Math.max(4,Math.ceil(Math.max(...pairs.map(x=>x.count))/4)*4)
 const color=palette[key==='orders'?0:2]
 const pts=pairs.map((x,i)=>[pairs.length===1?width/2:31+dx*i,165-x.count/top*144])
 const line=pts.map(pt=>pt.join(',')).join(' ')
 const axes=Array.from({length:5},(_,i)=>{
  const y=21+i*36
  return `<path d="M30 ${y}H${width-16}" stroke="#e6efea" stroke-dasharray="4 4"/><text x="16" y="${y+4}" text-anchor="middle">${top-i*top/4}</text>`
 }).join('')
 const ticks=pts.map(([x,y],i)=>{
   const p=pairs[i],label=p.label.length===10?p.label.slice(5):p.label
   const show=i%Math.ceil(pairs.length/(width>400?8:4))===0
   return `<circle cx="${x}" cy="${y}" r="${pairs.length>45?1.8:4}" stroke="white" fill="${color}"><title>${p.label} · ${p.count} ${unit}</title></circle>${show?'<text x="'+x+'" y="188" text-anchor="middle">'+label+'</text>':''}`
 }).join('')
 return `<svg class="chart" viewBox="0 0 ${width} 200" preserveAspectRatio="none"><defs><linearGradient id="${key}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".22"/><stop offset="1" stop-color="${color}" stop-opacity=".01"/></linearGradient></defs>
 ${axes}<polygon points="${pts[0][0]},165 ${line} ${pts.at(-1)[0]},165" fill="url(#${key})"/><polyline points="${line}" fill="none" stroke="${color}" stroke-width="2.6" stroke-linejoin="round"/>${ticks}</svg>`
}
function pie(data,total){
 if(!total)return empty()
 let acc=0
 const stops=data.map((x,i)=>{
  const start=acc
  acc+=x.count*100/total
  return palette[i%6]+' '+start+'% '+acc+'%'
 })
 return `<div class="piebox"><div class="donut" style="background:conic-gradient(${stops.join(',')})"><div><b>${total}</b><small>订单总数</small></div></div><div class="key">${data.map((x,i)=>`<div class="row"><i class="dot" style="background:${palette[i%6]}"></i><span>${esc(x.label)}</span><b>${x.count}</b><small>${x.percent}%</small></div>`).join('')}</div></div>`
}
function dashboard(d){
 const c=d.counts
 const kpi=(title,val,note,key)=>`<div class="kpi"><div class="kpihead">${title}<i class="square">${icon(key)}</i></div><div class="big">${val}</div><small>${note}</small></div>`
 const card=(name,unit,body)=>`<section class="panel"><div class="between"><h2>${name}</h2><small>${unit}</small></div>${body}</section>`
 const percent=n=>n==null?'暂无数据':n+'%'
 const bars=Object.keys(states).map((k,i)=>`<div class="hbar"><span>${states[k]}</span><div class="track"><div style="background:${palette[[1,2,3,4,0,5][i]]};width:${(c[k]||0)*100/(d.total||1)}%"></div></div><b>${c[k]||0}</b></div>`).join('')
 const ranking=d.ranking.map((x,i)=>`<div class="rank"><i>${i+1}</i><span>${esc(x.nickname)}</span><span>${x.accepted}</span><span>${x.completed}</span></div>`).join('')
 return `<div class="cards">
 ${kpi('注册用户',d.users.total,'全平台启用 '+d.users.enabled+' 人','users')}
 ${kpi('订单总量',d.total,'待接单 '+(c.PENDING||0)+' 单','orders')}
 ${kpi('进行中',c.IN_PROGRESS||0,'已接单 '+(c.ACCEPTED||0)+'　待确认 '+(c.WAIT_CONFIRM||0),'time')}
 ${kpi('已完成',c.COMPLETED||0,'完成率 '+percent(d.rates.completed)+'　取消率 '+percent(d.rates.cancelled),'done')}
 </div><div class="grid">
 ${card('订单趋势','新订单 · 单',trend(d.trend,'orders','单'))}
 ${card('订单类型占比','按创建时间',pie(d.category,d.total))}
 </div><div class="thirds">
 ${card('订单状态分布','单',d.total?bars:empty())}
 ${card('用户增长','新增 · 人',trend(d.growth,'users','人'))}
 ${card('跑腿员排行','接单前十名',ranking?'<div class="rank muted"><span>#</span><span>跑腿员</span><span>接单</span><span>完成</span></div>'+ranking:empty())}
 </div><div class="panel between" style="margin-top:17px"><div><b>有效账单汇总</b>　<small>按确认完成时间统计，未设置报酬只计单量</small></div><b>${d.income.count} 单　${yuan(d.income.amount)}</b></div>`
}
