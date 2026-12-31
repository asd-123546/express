-- 青禾校园跑腿 MySQL 8.0.32 · 在 Navicat 中先打开新建的 qinghe_demo 库，再运行此文件。

-- 只创建结构，不清空数据。已有不兼容的库请另建空库。管理员和分类由服务首次启动时补齐。仅新建空白演示库可在首次启动前执行 04-demo-data.sql。

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `users` (
  `id` INT NOT NULL AUTO_INCREMENT COMMENT '记录编号',
  `openid` VARCHAR(128) NOT NULL COMMENT '微信用户唯一标识或演示身份',
  `nickname` VARCHAR(30) NOT NULL COMMENT '昵称，1 至 30 字符',
  `phone` VARCHAR(11) NOT NULL DEFAULT '' COMMENT '手机号码，填写时为 11 位',
  `avatar` INT NULL COMMENT '头像图片编号',
  `campus` VARCHAR(40) NULL DEFAULT '' COMMENT '校区，最多 40 字符',
  `area` VARCHAR(40) NULL DEFAULT '' COMMENT '区域，最多 40 字符',
  `enabled` TINYINT NOT NULL DEFAULT 1 COMMENT '账号或分类是否启用',
  `created` BIGINT NOT NULL COMMENT '创建时间',
  `updated` BIGINT NOT NULL COMMENT '最后修改时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_openid` (`openid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='校园用户';

CREATE TABLE IF NOT EXISTS `admins` (
  `id` INT NOT NULL AUTO_INCREMENT COMMENT '记录编号',
  `username` VARCHAR(50) NOT NULL COMMENT '登录名，最长 50 字符',
  `passwordHash` VARCHAR(200) NOT NULL COMMENT '密码验证值，含盐，不保存明文',
  `enabled` TINYINT NULL DEFAULT 1 COMMENT '账号或分类是否启用',
  `created` BIGINT NOT NULL COMMENT '创建时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_admins_username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='管理员';

CREATE TABLE IF NOT EXISTS `sessions` (
  `digest` VARCHAR(64) NOT NULL COMMENT '会话令牌摘要',
  `role` VARCHAR(16) NOT NULL COMMENT 'user 或 admin',
  `account` INT NOT NULL COMMENT '用户或管理员编号，与 role 共同确定身份',
  `expires` BIGINT NOT NULL COMMENT '登录失效时间',
  PRIMARY KEY (`digest`),
  CHECK (role IN ('admin','user'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='登录会话';

CREATE TABLE IF NOT EXISTS `categories` (
  `id` INT NOT NULL AUTO_INCREMENT COMMENT '记录编号',
  `code` VARCHAR(30) NOT NULL COMMENT '分类编码，最多 30 字符',
  `name` VARCHAR(20) NOT NULL COMMENT '分类名称，最多 20 字符',
  `scene` VARCHAR(20) NOT NULL COMMENT '业务类型，EXPRESS、PURCHASE 或 DELIVERY',
  `description` VARCHAR(200) NULL DEFAULT '' COMMENT '分类说明，最多 200 字符',
  `sort` INT NULL DEFAULT 0 COMMENT '排序值，0 至 9999',
  `enabled` TINYINT NULL DEFAULT 1 COMMENT '账号或分类是否启用',
  `created` BIGINT NOT NULL COMMENT '创建时间',
  `updated` BIGINT NOT NULL COMMENT '最后修改时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_categories_code` (`code`),
  CHECK (scene IN ('EXPRESS','PURCHASE','DELIVERY'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='订单分类';

CREATE TABLE IF NOT EXISTS `addresses` (
  `id` INT NOT NULL AUTO_INCREMENT COMMENT '记录编号',
  `userId` INT NOT NULL COMMENT '用户编号',
  `label` VARCHAR(20) NOT NULL COMMENT '地址标签，最多 20 字符',
  `contact` VARCHAR(30) NOT NULL COMMENT '联系人，最多 30 字符',
  `phone` VARCHAR(11) NOT NULL COMMENT '手机号码，填写时为 11 位',
  `campus` VARCHAR(40) NOT NULL COMMENT '校区，最多 40 字符',
  `area` VARCHAR(40) NOT NULL COMMENT '区域，最多 40 字符',
  `building` VARCHAR(80) NOT NULL COMMENT '楼栋，最多 80 字符',
  `room` VARCHAR(30) NOT NULL COMMENT '房间，最多 30 字符',
  `detail` VARCHAR(150) NOT NULL COMMENT '详细地址，最多 150 字符',
  `isDefault` TINYINT NOT NULL DEFAULT 0 COMMENT '是否为默认地址',
  `updated` BIGINT NOT NULL COMMENT '最后修改时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `one_default` ((CASE WHEN isDefault=1 THEN userId ELSE NULL END)),
  CONSTRAINT `fk_addresses_userId` FOREIGN KEY (`userId`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='常用地址';

CREATE TABLE IF NOT EXISTS `orders` (
  `id` INT NOT NULL AUTO_INCREMENT COMMENT '记录编号',
  `no` VARCHAR(48) NOT NULL COMMENT '用户可见的唯一订单编号',
  `publisherId` INT NOT NULL COMMENT '发布者编号',
  `runnerId` INT NULL COMMENT '跑腿员编号',
  `categoryId` INT NOT NULL COMMENT '分类编号',
  `category` VARCHAR(30) NOT NULL COMMENT '分类名称快照',
  `scene` VARCHAR(20) NOT NULL COMMENT '业务类型，EXPRESS、PURCHASE 或 DELIVERY',
  `title` VARCHAR(40) NOT NULL COMMENT '任务标题，2 至 40 字符',
  `description` VARCHAR(500) NOT NULL COMMENT '任务说明，最多 500 字符',
  `pickup` VARCHAR(300) NOT NULL COMMENT '取件地点快照，手填上限 200 字符',
  `destination` VARCHAR(300) NOT NULL COMMENT '送达地点快照，手填上限 200 字符',
  `pickupBrief` VARCHAR(100) NOT NULL COMMENT '公开取件地点摘要',
  `destinationBrief` VARCHAR(100) NOT NULL COMMENT '公开送达地点摘要',
  `campus` VARCHAR(40) NOT NULL COMMENT '取件校区，最多 40 字符',
  `area` VARCHAR(40) NOT NULL COMMENT '取件区域，最多 40 字符',
  `destCampus` VARCHAR(40) NOT NULL COMMENT '送达校区，最多 40 字符',
  `destArea` VARCHAR(40) NOT NULL COMMENT '送达区域，最多 40 字符',
  `contact` VARCHAR(30) NOT NULL COMMENT '联系人，最多 30 字符',
  `phone` VARCHAR(11) NOT NULL COMMENT '手机号码，填写时为 11 位',
  `expected` BIGINT NULL COMMENT '期望送达时间，空值为不限时',
  `reward` INT NULL COMMENT '约定报酬，未约定为空',
  `extra` JSON NOT NULL COMMENT '按快递、代买、代送三种场景校验的 JSON',
  `status` VARCHAR(20) NOT NULL COMMENT 'PENDING、ACCEPTED、IN_PROGRESS、WAIT_CONFIRM、COMPLETED、CANCELLED、EXPIRED',
  `round` INT NOT NULL DEFAULT 0 COMMENT '接单轮次，从 0 开始，每次成功接单递增',
  `requestId` VARCHAR(100) NOT NULL COMMENT '发布幂等编号，6 至 100 字符',
  `created` BIGINT NOT NULL COMMENT '创建时间',
  `updated` BIGINT NOT NULL COMMENT '最后修改时间',
  `completed` BIGINT NULL COMMENT '完成时间',
  `cancelReason` VARCHAR(500) NULL COMMENT '取消、关闭或撤销的原因',
  PRIMARY KEY (`id`),
  KEY `runner_history` (`runnerId`, `status`, `categoryId`),
  KEY `deadlines` (`status`, `expected`),
  KEY `runner` (`runnerId`, `status`, `created` DESC),
  KEY `publisher` (`publisherId`, `created` DESC),
  KEY `kind` (`categoryId`, `status`, `created` DESC),
  KEY `hall` (`status`, `created` DESC),
  UNIQUE KEY `uq_orders_publisherId_requestId` (`publisherId`, `requestId`),
  UNIQUE KEY `uq_orders_no` (`no`),
  CONSTRAINT `fk_orders_categoryId` FOREIGN KEY (`categoryId`) REFERENCES `categories` (`id`),
  CONSTRAINT `fk_orders_runnerId` FOREIGN KEY (`runnerId`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_orders_publisherId` FOREIGN KEY (`publisherId`) REFERENCES `users` (`id`),
  CHECK (reward IS NULL OR reward >= 0),
  CHECK (runnerId IS NULL OR publisherId <> runnerId),
  CHECK (status IN ('PENDING','ACCEPTED','IN_PROGRESS','WAIT_CONFIRM','COMPLETED','CANCELLED','EXPIRED')),
  CHECK (scene IN ('EXPRESS','PURCHASE','DELIVERY')),
  CHECK (status NOT IN ('ACCEPTED','IN_PROGRESS','WAIT_CONFIRM','COMPLETED') OR runnerId IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='跑腿订单';

CREATE TABLE IF NOT EXISTS `events` (
  `id` INT NOT NULL AUTO_INCREMENT COMMENT '记录编号',
  `orderId` INT NOT NULL COMMENT '订单编号，关联内部主键',
  `actor` INT NOT NULL COMMENT '操作人编号，结合 role 解析，系统事件为 0',
  `role` VARCHAR(16) NOT NULL COMMENT 'USER、RUNNER、ADMIN 或 SYSTEM',
  `previous` VARCHAR(20) NULL COMMENT '变更前状态，首次发布为空',
  `status` VARCHAR(20) NOT NULL COMMENT '事件记录的订单状态',
  `title` VARCHAR(150) NOT NULL COMMENT '标题',
  `remark` VARCHAR(500) NULL COMMENT '事件说明',
  `created` BIGINT NOT NULL COMMENT '创建时间',
  PRIMARY KEY (`id`),
  KEY `last_transition` (`orderId`, `id` DESC),
  KEY `timeline` (`orderId`, `id`),
  CONSTRAINT `fk_events_orderId` FOREIGN KEY (`orderId`) REFERENCES `orders` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='订单时间线';

CREATE TABLE IF NOT EXISTS `evaluations` (
  `id` INT NOT NULL AUTO_INCREMENT COMMENT '记录编号',
  `orderId` INT NOT NULL COMMENT '订单编号，关联内部主键',
  `publisherId` INT NOT NULL COMMENT '发布者编号',
  `runnerId` INT NOT NULL COMMENT '跑腿员编号',
  `rating` TINYINT NOT NULL COMMENT '服务评分，1 至 5 星',
  `content` TEXT NULL COMMENT '评价正文，最多 500 字符',
  `created` BIGINT NOT NULL COMMENT '创建时间',
  `hidden` TINYINT NULL DEFAULT 0 COMMENT '是否隐藏评价内容',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_evaluations_orderId` (`orderId`),
  CONSTRAINT `fk_evaluations_runnerId` FOREIGN KEY (`runnerId`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_evaluations_publisherId` FOREIGN KEY (`publisherId`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_evaluations_orderId` FOREIGN KEY (`orderId`) REFERENCES `orders` (`id`),
  CHECK (rating BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='服务评价';

CREATE TABLE IF NOT EXISTS `images` (
  `id` INT NOT NULL AUTO_INCREMENT COMMENT '记录编号',
  `owner` INT NOT NULL COMMENT '上传用户编号',
  `mime` VARCHAR(30) NOT NULL COMMENT '图片媒体类型，JPEG 或 PNG',
  `bytes` MEDIUMBLOB NOT NULL COMMENT '内存库与备份保存图片字节，已分离的磁盘库保存空字节串',
  `created` BIGINT NOT NULL COMMENT '创建时间',
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_images_owner` FOREIGN KEY (`owner`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='图片元数据';

CREATE TABLE IF NOT EXISTS `attachments` (
  `id` INT NOT NULL AUTO_INCREMENT COMMENT '记录编号',
  `orderId` INT NOT NULL COMMENT '订单编号，关联内部主键',
  `round` INT NOT NULL COMMENT '接单轮次，从 0 开始，每次成功接单递增',
  `sender` INT NOT NULL COMMENT '发送用户编号',
  `type` VARCHAR(24) NOT NULL COMMENT 'PICKUP、DELIVERY、OTHER',
  `image` INT NOT NULL COMMENT '关联图片编号',
  `remark` VARCHAR(500) NULL COMMENT '凭证备注，最多 300 字符',
  `created` BIGINT NOT NULL COMMENT '创建时间',
  PRIMARY KEY (`id`),
  KEY `proof` (`orderId`, `round`),
  UNIQUE KEY `uq_attachments_image` (`image`),
  CONSTRAINT `fk_attachments_image` FOREIGN KEY (`image`) REFERENCES `images` (`id`),
  CONSTRAINT `fk_attachments_sender` FOREIGN KEY (`sender`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_attachments_orderId` FOREIGN KEY (`orderId`) REFERENCES `orders` (`id`),
  CHECK (type IN ('PICKUP','DELIVERY','OTHER'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='履约凭证';

CREATE TABLE IF NOT EXISTS `messages` (
  `id` INT NOT NULL AUTO_INCREMENT COMMENT '记录编号',
  `orderId` INT NOT NULL COMMENT '订单编号，关联内部主键',
  `round` INT NOT NULL COMMENT '接单轮次，从 0 开始，每次成功接单递增',
  `sender` INT NOT NULL COMMENT '发送用户编号',
  `content` TEXT NULL COMMENT '消息文字，最多 1000 字符，图文至少一项',
  `image` INT NULL COMMENT '关联图片编号',
  `created` BIGINT NOT NULL COMMENT '创建时间',
  PRIMARY KEY (`id`),
  KEY `chat` (`orderId`, `round`, `id`),
  UNIQUE KEY `uq_messages_image` (`image`),
  CONSTRAINT `fk_messages_image` FOREIGN KEY (`image`) REFERENCES `images` (`id`),
  CONSTRAINT `fk_messages_sender` FOREIGN KEY (`sender`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_messages_orderId` FOREIGN KEY (`orderId`) REFERENCES `orders` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='订单消息';

CREATE TABLE IF NOT EXISTS `complaints` (
  `id` INT NOT NULL AUTO_INCREMENT COMMENT '记录编号',
  `no` VARCHAR(48) NOT NULL COMMENT '投诉编号',
  `orderId` INT NOT NULL COMMENT '订单编号，关联内部主键',
  `round` INT NOT NULL COMMENT '接单轮次，从 0 开始，每次成功接单递增',
  `userId` INT NOT NULL COMMENT '用户编号',
  `type` VARCHAR(24) NOT NULL COMMENT '业务类型',
  `description` TEXT NOT NULL COMMENT '投诉内容，最多 1000 字符',
  `image` INT NULL COMMENT '关联图片编号',
  `status` VARCHAR(20) NOT NULL DEFAULT 'PENDING' COMMENT 'PENDING、PROCESSING、RESOLVED、REJECTED',
  `created` BIGINT NOT NULL COMMENT '创建时间',
  `result` VARCHAR(1000) NULL COMMENT '处理意见，最多 1000 字符',
  `adminId` INT NULL COMMENT '操作管理员编号',
  `handled` BIGINT NULL COMMENT '处理时间',
  PRIMARY KEY (`id`),
  KEY `user_cases` (`userId`, `id` DESC),
  UNIQUE KEY `one_case` (orderId, `round`, (CASE WHEN status IN ('PENDING','PROCESSING') THEN userId ELSE NULL END)),
  UNIQUE KEY `uq_complaints_no` (`no`),
  CONSTRAINT `fk_complaints_adminId` FOREIGN KEY (`adminId`) REFERENCES `admins` (`id`),
  CONSTRAINT `fk_complaints_image` FOREIGN KEY (`image`) REFERENCES `images` (`id`),
  CONSTRAINT `fk_complaints_userId` FOREIGN KEY (`userId`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_complaints_orderId` FOREIGN KEY (`orderId`) REFERENCES `orders` (`id`),
  CHECK (status IN ('PENDING','PROCESSING','RESOLVED','REJECTED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='订单投诉';

CREATE TABLE IF NOT EXISTS `announcements` (
  `id` INT NOT NULL AUTO_INCREMENT COMMENT '记录编号',
  `title` VARCHAR(150) NOT NULL COMMENT '公告标题，最多 150 字符',
  `content` TEXT NOT NULL COMMENT '公告正文，最多 10000 字符',
  `category` VARCHAR(30) NOT NULL COMMENT 'NOTICE、ACTIVITY、SERVICE',
  `status` VARCHAR(20) NOT NULL DEFAULT 'DRAFT' COMMENT 'DRAFT、PUBLISHED、OFFLINE',
  `top` TINYINT NULL DEFAULT 0 COMMENT '是否置顶',
  `publishAt` BIGINT NULL COMMENT '计划或实际发布时间',
  `expireAt` BIGINT NULL COMMENT '到期时间',
  `adminId` INT NOT NULL COMMENT '操作管理员编号',
  `publisher` INT NULL COMMENT '发布公告的管理员编号',
  `created` BIGINT NOT NULL COMMENT '创建时间',
  `updated` BIGINT NOT NULL COMMENT '最后修改时间',
  `notified` TINYINT NULL DEFAULT 0 COMMENT '是否完成通知分发',
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_announcements_publisher` FOREIGN KEY (`publisher`) REFERENCES `admins` (`id`),
  CONSTRAINT `fk_announcements_adminId` FOREIGN KEY (`adminId`) REFERENCES `admins` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='校园公告';

CREATE TABLE IF NOT EXISTS `notifications` (
  `id` INT NOT NULL AUTO_INCREMENT COMMENT '记录编号',
  `userId` INT NOT NULL COMMENT '用户编号',
  `orderId` INT NULL COMMENT '订单编号，关联内部主键',
  `announcementId` INT NULL COMMENT '关联公告',
  `complaintId` INT NULL COMMENT '关联投诉',
  `type` VARCHAR(24) NOT NULL COMMENT '订单、沟通、公告、投诉、认证或信用通知',
  `title` VARCHAR(150) NOT NULL COMMENT '标题',
  `content` TEXT NOT NULL COMMENT '正文',
  `created` BIGINT NOT NULL COMMENT '创建时间',
  `readAt` BIGINT NULL COMMENT '已读时间，空值为未读',
  PRIMARY KEY (`id`),
  KEY `inbox` (`userId`, `readAt`, `id`),
  UNIQUE KEY `uq_notifications_userId_announcementId` (`userId`, `announcementId`),
  CONSTRAINT `fk_notifications_complaintId` FOREIGN KEY (`complaintId`) REFERENCES `complaints` (`id`),
  CONSTRAINT `fk_notifications_announcementId` FOREIGN KEY (`announcementId`) REFERENCES `announcements` (`id`),
  CONSTRAINT `fk_notifications_orderId` FOREIGN KEY (`orderId`) REFERENCES `orders` (`id`),
  CONSTRAINT `fk_notifications_userId` FOREIGN KEY (`userId`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='站内通知';

CREATE TABLE IF NOT EXISTS `income` (
  `id` INT NOT NULL AUTO_INCREMENT COMMENT '记录编号',
  `orderId` INT NOT NULL COMMENT '订单编号，关联内部主键',
  `runnerId` INT NOT NULL COMMENT '跑腿员编号',
  `no` VARCHAR(48) NOT NULL COMMENT '原始订单编号快照',
  `category` VARCHAR(30) NOT NULL COMMENT '分类名称快照',
  `amount` INT NULL COMMENT '约定收入，未约定为空',
  `completed` BIGINT NOT NULL COMMENT '完成时间',
  `status` VARCHAR(20) NOT NULL DEFAULT 'VALID' COMMENT 'VALID 有效或 REVERSED 已冲正',
  `reversed` BIGINT NULL COMMENT '冲正时间',
  `reason` VARCHAR(500) NULL COMMENT '处理说明或变更原因',
  PRIMARY KEY (`id`),
  KEY `ledger` (`runnerId`, `completed`),
  UNIQUE KEY `uq_income_orderId` (`orderId`),
  CONSTRAINT `fk_income_runnerId` FOREIGN KEY (`runnerId`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_income_orderId` FOREIGN KEY (`orderId`) REFERENCES `orders` (`id`),
  CHECK (status IN ('VALID','REVERSED')),
  CHECK (amount IS NULL OR amount>=0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='收入账单';

CREATE TABLE IF NOT EXISTS `audit` (
  `id` INT NOT NULL AUTO_INCREMENT COMMENT '记录编号',
  `adminId` INT NOT NULL COMMENT '操作管理员编号',
  `action` VARCHAR(100) NOT NULL COMMENT '操作名称',
  `subject` VARCHAR(50) NOT NULL COMMENT '操作对象类型',
  `target` INT NOT NULL COMMENT '操作对象编号',
  `detail` TEXT NOT NULL COMMENT '审计摘要',
  `created` BIGINT NOT NULL COMMENT '创建时间',
  PRIMARY KEY (`id`),
  KEY `audit_trace` (`subject`, `target`),
  CONSTRAINT `fk_audit_adminId` FOREIGN KEY (`adminId`) REFERENCES `admins` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='管理审计';

CREATE TABLE IF NOT EXISTS `applications` (
  `id` INT NOT NULL AUTO_INCREMENT COMMENT '记录编号',
  `userId` INT NOT NULL COMMENT '用户编号',
  `realName` VARCHAR(30) NULL COMMENT '认证姓名，最多 30 字符',
  `student` VARCHAR(32) NULL COMMENT '学号，3 至 32 位字母、数字或连字符',
  `college` VARCHAR(60) NULL COMMENT '院系，最多 60 字符',
  `phone` VARCHAR(11) NULL COMMENT '手机号码，填写时为 11 位',
  `image` INT NULL COMMENT '关联图片编号',
  `status` VARCHAR(20) NOT NULL COMMENT 'PENDING、APPROVED、REJECTED',
  `created` BIGINT NOT NULL COMMENT '创建时间',
  `handled` BIGINT NULL COMMENT '处理时间',
  `reason` VARCHAR(500) NULL COMMENT '审核意见，最多 300 字符',
  `adminId` INT NULL COMMENT '操作管理员编号',
  PRIMARY KEY (`id`),
  KEY `case_history` (`userId`, `id` DESC),
  UNIQUE KEY `approved_student` ((CASE WHEN status='APPROVED' THEN student ELSE NULL END)),
  UNIQUE KEY `active_application` ((CASE WHEN status IN ('PENDING','APPROVED') THEN userId ELSE NULL END)),
  UNIQUE KEY `uq_applications_image` (`image`),
  CONSTRAINT `fk_applications_adminId` FOREIGN KEY (`adminId`) REFERENCES `admins` (`id`),
  CONSTRAINT `fk_applications_image` FOREIGN KEY (`image`) REFERENCES `images` (`id`),
  CONSTRAINT `fk_applications_userId` FOREIGN KEY (`userId`) REFERENCES `users` (`id`),
  CHECK (status IN ('PENDING','APPROVED','REJECTED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='跑腿员申请';

CREATE TABLE IF NOT EXISTS `credits` (
  `id` INT NOT NULL AUTO_INCREMENT COMMENT '记录编号',
  `userId` INT NOT NULL COMMENT '用户编号',
  `orderId` INT NULL COMMENT '订单编号，关联内部主键',
  `rule` VARCHAR(40) NOT NULL COMMENT '计分规则',
  `ref` VARCHAR(150) NOT NULL COMMENT '计分事项唯一标识，防止重复记分',
  `delta` INT NOT NULL COMMENT '实际变化分值',
  `balance` INT NOT NULL COMMENT '变更后分数，0 至 100',
  `reason` VARCHAR(500) NOT NULL COMMENT '处理说明或变更原因',
  `created` BIGINT NOT NULL COMMENT '创建时间',
  `adminId` INT NULL COMMENT '操作管理员编号',
  PRIMARY KEY (`id`),
  KEY `credit_user` (`userId`, `id`),
  UNIQUE KEY `uq_credits_ref` (`ref`),
  CONSTRAINT `fk_credits_adminId` FOREIGN KEY (`adminId`) REFERENCES `admins` (`id`),
  CONSTRAINT `fk_credits_orderId` FOREIGN KEY (`orderId`) REFERENCES `orders` (`id`),
  CONSTRAINT `fk_credits_userId` FOREIGN KEY (`userId`) REFERENCES `users` (`id`),
  CHECK (balance BETWEEN 0 AND 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='信用流水';

CREATE TABLE IF NOT EXISTS `appeals` (
  `id` INT NOT NULL AUTO_INCREMENT COMMENT '记录编号',
  `userId` INT NOT NULL COMMENT '用户编号',
  `creditId` INT NULL COMMENT '申诉对应的信用流水',
  `content` TEXT NULL COMMENT '复核说明，2 至 500 字符',
  `status` VARCHAR(20) NULL DEFAULT 'PENDING' COMMENT 'PENDING、APPROVED、REJECTED',
  `created` BIGINT NULL COMMENT '创建时间',
  `result` VARCHAR(1000) NULL COMMENT '复核意见，最多 300 字符',
  `handled` BIGINT NULL COMMENT '处理时间',
  `adminId` INT NULL COMMENT '操作管理员编号',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_appeals_creditId` (`creditId`),
  CONSTRAINT `fk_appeals_adminId` FOREIGN KEY (`adminId`) REFERENCES `admins` (`id`),
  CONSTRAINT `fk_appeals_creditId` FOREIGN KEY (`creditId`) REFERENCES `credits` (`id`),
  CONSTRAINT `fk_appeals_userId` FOREIGN KEY (`userId`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='信用申诉';

CREATE TABLE IF NOT EXISTS `alerts` (
  `id` INT NOT NULL AUTO_INCREMENT COMMENT '记录编号',
  `orderId` INT NULL COMMENT '订单编号，关联内部主键',
  `round` INT NULL COMMENT '接单轮次，从 0 开始，每次成功接单递增',
  `runnerId` INT NULL COMMENT '跑腿员编号',
  `stage` VARCHAR(20) NULL COMMENT '触发提醒时的订单状态',
  `created` BIGINT NULL COMMENT '首次提醒时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_alerts_orderId_round_stage` (`orderId`, `round`, `stage`),
  CONSTRAINT `fk_alerts_runnerId` FOREIGN KEY (`runnerId`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_alerts_orderId` FOREIGN KEY (`orderId`) REFERENCES `orders` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='超时提醒';

CREATE TABLE IF NOT EXISTS `preferences` (
  `id` INT NOT NULL COMMENT '设置偏好的用户编号',
  `categoryId` INT NULL COMMENT '优先推荐分类，空值按历史计算',
  `campus` VARCHAR(40) NULL COMMENT '校区，最多 40 字符',
  `area` VARCHAR(40) NULL COMMENT '区域，最多 40 字符',
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_preferences_categoryId` FOREIGN KEY (`categoryId`) REFERENCES `categories` (`id`),
  CONSTRAINT `fk_preferences_id` FOREIGN KEY (`id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='推荐偏好';

CREATE TABLE IF NOT EXISTS `settings` (
  `id` INT NOT NULL COMMENT '单例配置，使用编号 1',
  `value` JSON NOT NULL COMMENT '接单上限、提醒分钟数与五项推荐权重的 JSON',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='系统参数';

CREATE TABLE IF NOT EXISTS `impressions` (
  `id` INT NOT NULL AUTO_INCREMENT COMMENT '记录编号',
  `userId` INT NULL COMMENT '用户编号',
  `orderId` INT NULL COMMENT '订单编号，关联内部主键',
  `round` INT NULL COMMENT '曝光时的轮次，接单前记录',
  `source` VARCHAR(20) NULL COMMENT '列表来源，hall 或 recommend',
  `score` DECIMAL(6,2) NULL COMMENT '推荐匹配分，普通列表为空',
  `created` BIGINT NULL COMMENT '最近一次返回列表的时间',
  `accepted` BIGINT NULL COMMENT '接单归因时间，未转化为空',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_impressions_userId_orderId_round_source` (`userId`, `orderId`, `round`, `source`),
  CONSTRAINT `fk_impressions_orderId` FOREIGN KEY (`orderId`) REFERENCES `orders` (`id`),
  CONSTRAINT `fk_impressions_userId` FOREIGN KEY (`userId`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='列表曝光与接单归因';

CREATE TABLE IF NOT EXISTS `image_files` (
  `id` INT NOT NULL COMMENT '对应的图片编号',
  `file` VARCHAR(64) NOT NULL COMMENT '服务端生成的随机私有文件名',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_image_files_file` (`file`),
  CONSTRAINT `fk_image_files_id` FOREIGN KEY (`id`) REFERENCES `images` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='私有图片定位';

CREATE TABLE IF NOT EXISTS `removed_proofs` (
  `id` INT NOT NULL COMMENT '已移除的凭证编号',
  `created` BIGINT NULL COMMENT '移除时间',
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_removed_proofs_id` FOREIGN KEY (`id`) REFERENCES `attachments` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='凭证移除记录';

CREATE TABLE IF NOT EXISTS `complaint_runners` (
  `id` INT NOT NULL COMMENT '投诉编号，关联内部主键',
  `runnerId` INT NULL COMMENT '跑腿员编号',
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_complaint_runners_runnerId` FOREIGN KEY (`runnerId`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_complaint_runners_id` FOREIGN KEY (`id`) REFERENCES `complaints` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='投诉时的跑腿员';

CREATE TABLE IF NOT EXISTS `message_rounds` (
  `id` INT NOT NULL COMMENT '消息通知编号',
  `round` INT NOT NULL COMMENT '接单轮次，从 0 开始，每次成功接单递增',
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_message_rounds_id` FOREIGN KEY (`id`) REFERENCES `notifications` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin COMMENT='消息通知轮次';

-- 用户头像与图片所有者双向关联，最后添加头像外键。重复执行不会重复添加。
SET @avatar_ddl = IF(
  EXISTS(SELECT 1 FROM information_schema.key_column_usage WHERE table_schema=DATABASE() AND table_name='users' AND column_name='avatar' AND referenced_table_name='images'),
  'SELECT 1',
  'ALTER TABLE users ADD CONSTRAINT fk_users_avatar FOREIGN KEY (avatar) REFERENCES images(id)'
);
PREPARE avatar_fk FROM @avatar_ddl;
EXECUTE avatar_fk;
DEALLOCATE PREPARE avatar_fk;
