import {initDemo} from './policy.mjs'
import { hash,check,distribute } from './core.mjs'
import { createOrder,transition } from './orders.mjs'

export async function initialize(db,config){
  const now=Date.now()
  if(!await db.one('SELECT id FROM admins')){
    check(config.password?.length>=10,'请通过 ADMIN_PASSWORD 设置至少 10 位的初始密码')
    await db.add('admins',{username:'admin',passwordHash:hash(config.password),created:now})
  }
  if(!await db.one('SELECT id FROM categories')){
    for(const [code,name,sort] of [['EXPRESS','代取快递',1],['PURCHASE','代买商品',2],['DELIVERY','代送物品',3]]){
      await db.add('categories',{code,scene:code,name,sort,created:now,updated:now})
    }
  }
  if(!config.demo||await db.one('SELECT id FROM users'))return
  const users=[]
  for(const [i,nickname] of ['林小满','陈一舟','许知夏'].entries()){
    const fields={openid:'demo:'+(i+1),nickname,phone:'1380000000'+(i+1),campus:'主校区',area:i===1?'南区':'北区',
      created:now-(8-i*3)*86400000,updated:now}
    users.push({...fields,id:await db.add('users',fields)})
  }
  await initDemo(db,config)
  for(const u of users)await db.add('addresses',{userId:u.id,label:'宿舍',contact:u.nickname,phone:u.phone,campus:u.campus,area:u.area,
    building:u.area+'学生公寓',room:(u.id+1)+' 栋',detail:'一楼大厅',isDefault:1,updated:now})
  const examples=[
    [1,1,'南门驿站取两个小件','南门菜鸟驿站','润泽公寓 3 栋','两个轻的小纸箱，请保持外包装完整。',5],
    [2,2,'帮带一杯燕麦拿铁','北苑咖啡店','图书馆东门','大杯少冰，不加糖，到了发消息。',4.5],
    [0,3,'送一份社团活动资料','大学生活动中心','信息楼 A 区','文件袋已封好，交给值班同学。',6],
    [1,3,'羽毛球拍送到体育馆','南区学生公寓','体育馆正门','共两支，球拍在蓝色袋子里。',3],
    [2,1,'帮取一箱学习用品','北门快递中心','材料楼一楼','中号纸箱，约两公斤。',7.5],
    [0,2,'食堂帮带一份午餐','第一食堂','北区学生公寓','请带餐具，谢谢。',null]
  ]
  for(let i=0;i<examples.length+9;i++){
    const [who,categoryId,title,pickup,destination,description,reward]=examples[i%examples.length]
    const user=users[who],time=now-(i<6?(i+1)*120000:(i-5)*86400000)
    const b={categoryId,title,description,pickup,destination,reward,campus:user.campus,area:user.area,
      contact:user.nickname,phone:user.phone,requestId:'sample-'+i,extra:{code:'DEMO-320',item:categoryId===2?'按说明购买':title,quantity:1}}
    const ctx={db,role:'user',user,uid:user.id,b,now:time}
    const {id}=await createOrder(ctx)
    if(i>=6){
      const runner=users[(who+1)%3]
      if(i%3===0)await transition({...ctx,id,b:{reason:'演示数据，计划有变'},now:time+6000},'cancel')
      else{
        const run={...ctx,id,user:runner,uid:runner.id}
        await transition({...run,now:time+1000},'accept')
        await transition({...run,now:time+2000},'start')
        for(const type of categoryId===1?['PICKUP','DELIVERY']:['DELIVERY']){
          const image=await db.add('images',{owner:runner.id,mime:'image/png',bytes:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64'),created:time+3000})
          await db.add('attachments',{orderId:id,round:1,sender:runner.id,type,image,remark:'系统初始化演示占位图',created:time+3000})
          await db.add('events',{orderId:id,actor:runner.id,role:'RUNNER',previous:'IN_PROGRESS',status:'IN_PROGRESS',title:'演示凭证',created:time+3000})
        }
        await transition({...run,now:time+4000},'submit-completion')
        await transition({...ctx,id,now:time+5000},'confirm-completion')
      }
    }
  }
  await db.add('announcements',{title:'校园跑腿服务指南',content:'请在校内公共区域交接物品。取件码请填写在专用栏，切勿在公开标题或任务说明里留下联系方式。\n\n订单有争议时，请在详情页提交反馈，保留凭证并等待管理员处理。',category:'SERVICE',status:'PUBLISHED',top:1,
    publishAt:now,adminId:1,publisher:1,created:now,updated:now})
  await distribute(db,now)
}
