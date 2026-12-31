// 业务名称来自 V1.2 第 8 章及后续扩展。类型、约束与索引直接读取实际 DDL。
export const groups={
  '身份与认证':{users:'校园用户',admins:'管理员',sessions:'登录会话',addresses:'常用地址',applications:'跑腿员申请'},
  '订单与履约':{categories:'订单分类',orders:'跑腿订单',events:'订单时间线',attachments:'履约凭证',removed_proofs:'凭证移除记录',alerts:'超时提醒'},
  '沟通与通知':{messages:'订单消息',notifications:'站内通知',message_rounds:'消息通知轮次',announcements:'校园公告'},
  '评价与账务':{evaluations:'服务评价',income:'收入账单',credits:'信用流水',appeals:'信用申诉'},
  '纠纷与管理':{complaints:'订单投诉',complaint_runners:'投诉时的跑腿员',audit:'管理审计',settings:'系统参数'},
  '推荐与文件':{preferences:'推荐偏好',impressions:'列表曝光与接单归因',images:'图片元数据',image_files:'私有图片定位'}
}
export const suggested={
  users:'8.3 sys_user',admins:'8.4 sys_admin',categories:'8.5 order_category',orders:'8.6 run_order',
  events:'8.8 order_status_log',evaluations:'8.9 order_evaluation',addresses:'8.11 user_address',
  attachments:'8.12 order_attachment',messages:'8.13 order_message',complaints:'8.14 order_complaint',
  notifications:'8.15 user_notification',income:'8.16 runner_income_record',announcements:'8.17 sys_announcement'
}
export const labels={
  id:'记录编号',openid:'微信用户唯一标识或演示身份',nickname:'昵称，1 至 30 字符',phone:'手机号码，填写时为 11 位',avatar:'头像图片编号',
  campus:'校区，最多 40 字符',area:'区域，最多 40 字符',enabled:'账号或分类是否启用',created:'创建时间',updated:'最后修改时间',
  username:'登录名，最长 50 字符',passwordHash:'密码验证值，含盐，不保存明文',digest:'会话令牌摘要',role:'身份类型',
  account:'用户或管理员编号，与 role 共同确定身份',expires:'登录失效时间',code:'分类编码，最多 30 字符',name:'分类名称，最多 20 字符',
  scene:'业务类型，EXPRESS、PURCHASE 或 DELIVERY',description:'说明',sort:'排序值，0 至 9999',userId:'用户编号',label:'地址标签，最多 20 字符',
  contact:'联系人，最多 30 字符',building:'楼栋，最多 80 字符',room:'房间，最多 30 字符',detail:'详细地址，最多 150 字符',
  isDefault:'是否为默认地址',no:'业务编号',publisherId:'发布者编号',runnerId:'跑腿员编号',categoryId:'分类编号',category:'分类名称快照',
  title:'标题',pickup:'取件地点快照，手填上限 200 字符',destination:'送达地点快照，手填上限 200 字符',pickupBrief:'公开取件地点摘要',
  destinationBrief:'公开送达地点摘要',destCampus:'送达校区，最多 40 字符',destArea:'送达区域，最多 40 字符',expected:'期望送达时间，空值为不限时',
  reward:'约定报酬，未约定为空',extra:'按快递、代买、代送三种场景校验的 JSON',status:'业务状态',round:'接单轮次，从 0 开始，每次成功接单递增',
  requestId:'发布幂等编号，6 至 100 字符',completed:'完成时间',cancelReason:'取消、关闭或撤销的原因',orderId:'订单编号，关联内部主键',
  actor:'操作人编号，结合 role 解析，系统事件为 0',previous:'变更前状态，首次发布为空',remark:'事件说明',
  rating:'服务评分，1 至 5 星',content:'正文',hidden:'是否隐藏评价内容',owner:'上传用户编号',mime:'图片媒体类型，JPEG 或 PNG',
  bytes:'MySQL 保存原始图片，SQLite 磁盘库分离后保存空字节串',sender:'发送用户编号',type:'业务类型',image:'关联图片编号',
  result:'处理结果',adminId:'操作管理员编号',handled:'处理时间',top:'是否置顶',publishAt:'计划或实际发布时间',expireAt:'到期时间',
  publisher:'发布公告的管理员编号',notified:'是否完成通知分发',announcementId:'关联公告',complaintId:'关联投诉',readAt:'已读时间，空值为未读',
  amount:'约定收入，未约定为空',reversed:'冲正时间',reason:'处理说明或变更原因',action:'操作名称',subject:'操作对象类型',
  target:'操作对象编号',realName:'认证姓名，最多 30 字符',student:'学号，3 至 32 位字母、数字或连字符',college:'院系，最多 60 字符',
  rule:'计分规则',ref:'计分事项唯一标识，防止重复记分',delta:'实际变化分值',balance:'变更后分数，0 至 100',creditId:'申诉对应的信用流水',
  stage:'触发提醒时的订单状态',value:'接单上限、提醒分钟数与五项推荐权重的 JSON',source:'列表来源，hall 或 recommend',
  score:'推荐匹配分，普通列表为空',accepted:'接单归因时间，未转化为空',file:'服务端生成的随机私有文件名'
}
export const overrides={
  orders:{no:'用户可见的唯一订单编号',title:'任务标题，2 至 40 字符',description:'任务说明，最多 500 字符',campus:'取件校区，最多 40 字符',area:'取件区域，最多 40 字符',
    status:'PENDING、ACCEPTED、IN_PROGRESS、WAIT_CONFIRM、COMPLETED、CANCELLED、EXPIRED'},
  sessions:{role:'user 或 admin'},categories:{description:'分类说明，最多 200 字符'},
  events:{role:'USER、RUNNER、ADMIN 或 SYSTEM',status:'事件记录的订单状态'},
  announcements:{title:'公告标题，最多 150 字符',content:'公告正文，最多 10000 字符',category:'NOTICE、ACTIVITY、SERVICE',status:'DRAFT、PUBLISHED、OFFLINE'},
  attachments:{type:'PICKUP、DELIVERY、OTHER',remark:'凭证备注，最多 300 字符'},
  removed_proofs:{id:'已移除的凭证编号',created:'移除时间'},messages:{content:'消息文字，最多 1000 字符，图文至少一项'},
  evaluations:{content:'评价正文，最多 500 字符'},applications:{status:'PENDING、APPROVED、REJECTED',reason:'审核意见，最多 300 字符'},
  appeals:{status:'PENDING、APPROVED、REJECTED',content:'复核说明，2 至 500 字符',result:'复核意见，最多 300 字符'},
  complaints:{no:'投诉编号',status:'PENDING、PROCESSING、RESOLVED、REJECTED',description:'投诉内容，最多 1000 字符',result:'处理意见，最多 1000 字符'},
  complaint_runners:{id:'投诉编号，关联内部主键'},notifications:{type:'订单、沟通、公告、投诉、认证或信用通知'},
  message_rounds:{id:'消息通知编号'},income:{no:'原始订单编号快照',status:'VALID 有效或 REVERSED 已冲正'},
  preferences:{id:'设置偏好的用户编号',categoryId:'优先推荐分类，空值按历史计算'},impressions:{created:'最近一次返回列表的时间',round:'曝光时的轮次，接单前记录'},
  image_files:{id:'对应的图片编号'},settings:{id:'单例配置，使用编号 1'},audit:{detail:'审计摘要'},
  alerts:{created:'首次提醒时间'}
}
