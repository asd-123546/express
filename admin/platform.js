const reviewStates={PENDING:'待审核',APPROVED:'已通过',REJECTED:'已驳回'}
const platformColumns={
 reconciliation:['订单编号','当前状态','时间线','本轮取件 / 交付','账单（约定报酬）','评分','核验结果','操作'],
 applications:['申请时间','用户','进度','处理时间','审核意见','操作'],
 credits:['时间','用户','关联订单','变动','余额','原因'],
 appeals:['申诉说明','用户','订单','原扣分','处理状态','结果','操作'],
 alerts:['任务','订单','超时阶段','当前状态','提醒时间','操作'],
 evaluations:['评价内容','订单','跑腿员','评分','时间','状态','操作']
}
function platformCells(x){
 const related=btn('订单详情','related',x.orderId)
 switch(section){
  case 'reconciliation':return [esc(x.no),pill(states[x.status]),x.eventCount+' 条',x.pickups+' / '+x.deliveries,
   x.billStatus?(x.billStatus==='REVERSED'?'已冲正 · ':'')+yuan(x.billAmount):'无账单',x.rating?x.rating+' 星':'—',
   pill(x.issue||'一致',x.issue?'warn':''),btn('查看订单','related',x.id)]
  case 'applications':return [time(x.created),'#'+x.userId,pill(reviewStates[x.status]),time(x.handled),esc(x.reason),x.image?btn('核验材料','verify',x.id):'演示账号']
  case 'credits':return [time(x.created),'#'+x.userId,related+' #'+x.orderId,(x.delta>0?'+':'')+x.delta,x.balance,esc(x.reason)]
  case 'appeals':return [esc(x.content)+'<small>'+time(x.created)+'</small>','#'+x.userId,related,x.delta,pill(reviewStates[x.status]),esc(x.result),x.status==='PENDING'?btn('处理申诉','appeal',x.id):'—']
  case 'alerts':return [esc(x.title)+'<small>第 '+x.round+' 轮 · 跑腿员 #'+x.runnerId+'</small>','#'+x.orderId,states[x.stage],pill(states[x.status],x.stage===x.status&&x.currentRound===x.round?'warn':'dim'),time(x.created),related+(x.stage==='IN_PROGRESS'&&!x.scored?btn('判定有责','late',x.id):'')]
  case 'evaluations':return [esc(x.content)||'无文字','#'+x.orderId,'#'+x.runnerId,x.rating+' 星',time(x.created),pill(x.hidden?'已隐藏':'展示中',x.hidden?'dim':''),related+btn(x.hidden?'恢复':'隐藏','moderate',x.orderId)]
 }
}
function decision(action,id){
 return form(action,'<label>审核结论'+select('status',{APPROVED:'通过',REJECTED:'驳回'})+'</label>'+area('处理意见',action==='verify'?'reason':'result','',300),'确认审核',id)
}
function penaltyForm(id,late=false,fraud=false){
 const rules=late?{LATE:'有责超时 −5'}:{COMPLAINT:'投诉成立 −10'}
 if(fraud)rules.FRAUD='虚假完成 −20'
 return '<h3>责任认定</h3><p>仅在确认跑腿员责任后使用。同轮同类事件只计一次。</p>'+form('penalty','<label>判定结果'+select('rule',rules)+'</label>'+area('核实依据','reason','',300),'确认扣分',id)
}
async function platformAction(name,id,x){
 if(name==='verify'){
   const a=await post('/applications/'+id+'/view')
   const html=dl({'申请用户':'#'+a.userId,'姓名':a.realName,'学号':a.student,'院系':a.college,'联系电话':a.phone,'提交时间':time(a.created)})+
    '<img class="credential" alt="校园证明" src="'+esc(a.url)+'">'+(a.status==='PENDING'?decision('verify',id):dl({'结论':reviewStates[a.status],'意见':a.reason}))
   return dialog('核验跑腿员申请',html)
 }
 if(name==='appeal')return dialog('复核信用申诉',dl({'用户':x.userId,'订单':x.orderId,'扣分原因':x.reason,'变动':x.delta,'申诉内容':x.content})+decision('appeal',id))
 if(name==='late')return dialog('核实超时责任',dl({'订单':x.title,'接单人':x.runnerId,'接单轮次':x.round})+penaltyForm(id,true))
 if(name==='moderate'){
   const ev=rows.find(r=>r.orderId===Number(id))
   return dialog('管理服务评价',dl({'原文':ev.content,'评分':ev.rating})+form('moderate',field('管理原因','reason')+'<input type="hidden" name="hidden" value="'+(ev.hidden?0:1)+'">',ev.hidden?'恢复显示':'隐藏评价',id))
 }
 if(name==='backup'&&confirm('备份数据库和私有图片到服务端 backups 目录？')){
   const result=await post('/backup')
   dialog('备份已生成',dl({'服务端文件':'backups/'+result.name,'恢复验证':'请在独立空库恢复并运行订单核验，不要覆盖当前库。'}))
 }
}
function settingsPanel(data){
 const labels={region:'区域权重 %',preference:'类型权重 %',time:'时间权重 %',reward:'报酬权重 %',fresh:'新鲜度权重 %',cap:'同时接单上限',startMinutes:'未开始提醒（分钟）',confirmMinutes:'待确认提醒（分钟）'}
 return '<div class="settingGrid"><section class="panel padded"><h2>推荐与履约规则</h2><p>五项权重之和应为 100。V1.2 默认权重依次为 30%、25%、20%、15%、10%。超时只触发提醒。</p>'+
 btn('填入 V1.2 默认权重','resetWeights','','soft')+'<p>仅调整下方五项权重，点击保存参数后生效。</p>'+
 form('settings',Object.entries(labels).map(([key,label])=>field(label,key,data[key],'number')).join(''),'保存参数')+
 '</section><section class="panel padded"><h2>报表导出</h2><p>用户按注册日期、订单按发布日期、账单按完成日期筛选。留空导出全部。</p>'+
 form('export','<label class="wide">报表'+select('type',{users:'用户（手机号脱敏）',orders:'订单',income:'账单'})+'</label>'+field('开始日期','from','','date',false)+field('结束日期','to','','date',false),'导出 Excel')+
 '<h2>数据备份</h2><p>包含认证材料、订单和图片。SQL 备份不包含登录会话。仅保存在服务端，请限制目录访问。</p>'+btn('生成完整备份','backup','','soft')+
 '</section><section class="panel padded"><h2>修改管理密码</h2><p>修改后全部管理会话退出，请用新密码登录。</p>'+
 form('password',field('当前密码','current','','password')+field('新密码（至少 10 位）','next','','password')+field('确认新密码','confirm','','password'),'修改密码')+'</section></div>'
}
function experiment(data){
 return '<section class="panel padded">'+filterBar()+'<h2>大厅与推荐的接单表现</h2><p>每名同学、订单、接单轮次和列表来源仅计一次曝光，以最近返回列表的时间为准。接单归给最后一次曝光。首页推荐也计入推荐列表。</p>'+
 (data.length?'<table><thead><tr><th>来源</th><th>曝光次数</th><th>接单次数</th><th>接单率</th><th>平均匹配分</th></tr></thead><tbody>'+data.map(x=>'<tr><td>'+(x.source==='recommend'?'推荐列表':'普通大厅')+'</td><td>'+x.views+'</td><td>'+x.accepts+'</td><td>'+x.rate+'%</td><td>'+(x.score??'—')+'</td></tr>').join('')+'</tbody></table>':empty())+
 '<p>数据来自接口真实返回记录，包含演示操作。两组用户自行选择入口，结果仅供描述，不能直接推断推荐带来的提升。</p></section>'
}
