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
