-- 仅供本机空白 qinghe_demo 库。在 Navicat 新查询中以 UTF-8 整份执行，先运行 01-schema.sql。

-- 也可直接启动演示服务。仅导入虚构业务数据，后端首次启动时创建管理员和公告。

-- 在空库导入时保留各表对应编号，不会删除、替换或覆盖已有记录。图片来自项目 icons 目录。

START TRANSACTION;

SET @qh_now = CAST(UNIX_TIMESTAMP(CURRENT_TIMESTAMP(3))*1000 AS SIGNED);

SET @qh_empty = 0;

SET @qh_empty = (DATABASE() = 'qinghe_demo'
  AND NOT EXISTS(SELECT 1 FROM `categories`)
  AND NOT EXISTS(SELECT 1 FROM `users`)
  AND NOT EXISTS(SELECT 1 FROM `addresses`)
  AND NOT EXISTS(SELECT 1 FROM `applications`)
  AND NOT EXISTS(SELECT 1 FROM `orders`)
  AND NOT EXISTS(SELECT 1 FROM `events`)
  AND NOT EXISTS(SELECT 1 FROM `images`)
  AND NOT EXISTS(SELECT 1 FROM `attachments`)
  AND NOT EXISTS(SELECT 1 FROM `messages`)
  AND NOT EXISTS(SELECT 1 FROM `evaluations`)
  AND NOT EXISTS(SELECT 1 FROM `credits`)
  AND NOT EXISTS(SELECT 1 FROM `income`)
  AND NOT EXISTS(SELECT 1 FROM `notifications`)
  AND NOT EXISTS(SELECT 1 FROM `message_rounds`)
  AND NOT EXISTS(SELECT 1 FROM `admins`)
  AND NOT EXISTS(SELECT 1 FROM `announcements`));

INSERT INTO `categories` (`id`,`code`,`name`,`scene`,`description`,`sort`,`enabled`,`created`,`updated`)
SELECT * FROM (VALUES
  ROW(1,'EXPRESS','代取快递','EXPRESS','',1,1,@qh_now-1382400000,@qh_now-1382400000),
  ROW(2,'PURCHASE','代买商品','PURCHASE','',2,1,@qh_now-1382400000,@qh_now-1382400000),
  ROW(3,'DELIVERY','代送物品','DELIVERY','',3,1,@qh_now-1382400000,@qh_now-1382400000)
) AS sample WHERE @qh_empty = 1;

INSERT INTO `users` (`id`,`openid`,`nickname`,`phone`,`avatar`,`campus`,`area`,`enabled`,`created`,`updated`)
SELECT * FROM (VALUES
  ROW(1,'demo:1','林小满','13800000001',NULL,'主校区','北区',1,@qh_now-1296000000,@qh_now-1296000000),
  ROW(2,'demo:2','陈一舟','13800000002',NULL,'主校区','南区',1,@qh_now-1209600000,@qh_now-1209600000),
  ROW(3,'demo:3','许知夏','13800000003',NULL,'主校区','北区',1,@qh_now-1123200000,@qh_now-1123200000)
) AS sample WHERE @qh_empty = 1;

INSERT INTO `addresses` (`id`,`userId`,`label`,`contact`,`phone`,`campus`,`area`,`building`,`room`,`detail`,`isDefault`,`updated`)
SELECT * FROM (VALUES
  ROW(1,1,'宿舍','林小满','13800000001','主校区','北区','北区学生公寓','2 栋','一楼大厅',1,@qh_now-1296000000),
  ROW(2,2,'宿舍','陈一舟','13800000002','主校区','南区','南区学生公寓','3 栋','一楼大厅',1,@qh_now-1209600000),
  ROW(3,3,'宿舍','许知夏','13800000003','主校区','北区','北区学生公寓','4 栋','一楼大厅',1,@qh_now-1123200000)
) AS sample WHERE @qh_empty = 1;

INSERT INTO `applications` (`id`,`userId`,`realName`,`student`,`college`,`phone`,`image`,`status`,`created`,`handled`,`reason`,`adminId`)
SELECT * FROM (VALUES
  ROW(1,1,NULL,NULL,NULL,NULL,NULL,'APPROVED',@qh_now-1296000000,@qh_now-1296000000,'演示账号预置认证',NULL),
  ROW(2,2,NULL,NULL,NULL,NULL,NULL,'APPROVED',@qh_now-1209600000,@qh_now-1209600000,'演示账号预置认证',NULL),
  ROW(3,3,NULL,NULL,NULL,NULL,NULL,'APPROVED',@qh_now-1123200000,@qh_now-1123200000,'演示账号预置认证',NULL)
) AS sample WHERE @qh_empty = 1;

INSERT INTO `orders` (`id`,`no`,`publisherId`,`runnerId`,`categoryId`,`category`,`scene`,`title`,`description`,`pickup`,`destination`,`pickupBrief`,`destinationBrief`,`campus`,`area`,`destCampus`,`destArea`,`contact`,`phone`,`expected`,`reward`,`extra`,`status`,`round`,`requestId`,`created`,`updated`,`completed`,`cancelReason`)
SELECT * FROM (VALUES
  ROW(1,'QHMYB79G4Z1E57CDAA',1,2,1,'代取快递','EXPRESS','代取绘图纸筒','长纸筒请平放，避免挤压。','北门快递中心','北区学生公寓 2 栋','北门','北区学生公寓','主校区','北区','主校区','','林小满','13800000001',NULL,500,'{"company":"","code":"DEMO-320"}','COMPLETED',1,'sample-0',@qh_now-777600000,@qh_now-776220000,@qh_now-776220000,NULL),
  ROW(2,'QHMYB79G54A8BEE21F',2,3,2,'代买商品','PURCHASE','带两本方格笔记本','请选 A5 方格本。','南区超市','第二教学楼','南区超市','第二教学楼','主校区','南区','主校区','','陈一舟','13800000002',NULL,350,'{"item":"带两本方格笔记本","quantity":2,"budget":1500,"substitute":0,"rule":""}','COMPLETED',1,'sample-1',@qh_now-691200000,@qh_now-689820000,@qh_now-689820000,NULL),
  ROW(3,'QHMYB79G56EC0EF307',3,NULL,3,'代送物品','DELIVERY','送辩论赛计时牌','交给门口的志愿者。','大学生活动中心','第一教学楼','大学生活动中心','第一教学楼','主校区','北区','主校区','','许知夏','13800000003',NULL,600,'{"item":"送辩论赛计时牌","quantity":1,"handover":""}','CANCELLED',0,'sample-2',@qh_now-604800000,@qh_now-604500000,NULL,'比赛改期，暂时不用送了。'),
  ROW(4,'QHMYB79G573AE19ACA',3,1,3,'代送物品','DELIVERY','送合唱团演出服','两套服装均已装袋。','南区学生公寓','大学生活动中心','南区学生公寓','大学生活动中心','主校区','北区','主校区','','许知夏','13800000003',NULL,700,'{"item":"送合唱团演出服","quantity":2,"handover":""}','COMPLETED',1,'sample-3',@qh_now-518400000,@qh_now-517020000,@qh_now-517020000,NULL),
  ROW(5,'QHMYB79G593E6B4BDD',1,NULL,2,'代买商品','PURCHASE','帮买黑色中性笔','黑色 0.5 毫米笔芯。','北区超市','图书馆','北区超市','图书馆','主校区','北区','主校区','','林小满','13800000001',NULL,300,'{"item":"帮买黑色中性笔","quantity":1,"budget":500,"substitute":0,"rule":""}','CANCELLED',0,'sample-4',@qh_now-432000000,@qh_now-431700000,NULL,'已在书包里找到备用笔。'),
  ROW(6,'QHMYB79G5901CCB25F',2,3,1,'代取快递','EXPRESS','取一箱实验记录本','请送到一楼大厅。','南门驿站','信息楼 A 区','南门驿站','信息楼','主校区','南区','主校区','','陈一舟','13800000002',NULL,800,'{"company":"","code":"DEMO-325"}','COMPLETED',1,'sample-5',@qh_now-345600000,@qh_now-344220000,@qh_now-344220000,NULL),
  ROW(7,'QHMYB79G5B89079448',3,1,2,'代买商品','PURCHASE','帮带社团活动用纸杯','一包五十只即可。','北区超市','体育馆','北区超市','体育馆','主校区','北区','主校区','','许知夏','13800000003',NULL,400,'{"item":"帮带社团活动用纸杯","quantity":1,"budget":1200,"substitute":0,"rule":""}','COMPLETED',1,'sample-6',@qh_now-259200000,@qh_now-257820000,@qh_now-257820000,NULL),
  ROW(8,'QHMYB79G5C4F1C7F9C',2,NULL,1,'代取快递','EXPRESS','代取教材包裹','教材较重，可用推车。','南门菜鸟驿站','南区学生公寓 3 栋','南门','南区学生公寓','主校区','南区','主校区','','陈一舟','13800000002',NULL,700,'{"company":"","code":"DEMO-327"}','CANCELLED',0,'sample-7',@qh_now-172800000,@qh_now-172500000,NULL,'室友顺路代取了。'),
  ROW(9,'QHMYB79G5C61B7A48E',1,2,3,'代送物品','DELIVERY','送摄影展海报','海报已卷好，请勿折叠。','信息楼','图书馆东门','信息楼','图书馆','主校区','北区','主校区','','林小满','13800000001',NULL,550,'{"item":"送摄影展海报","quantity":1,"handover":""}','COMPLETED',1,'sample-8',@qh_now-86400000,@qh_now-85020000,@qh_now-85020000,NULL),
  ROW(10,'QHMYB79G5ED5187BF0',1,NULL,2,'代买商品','PURCHASE','食堂帮带一份午餐','番茄鸡蛋饭，请带餐具。','第一食堂','北区学生公寓','第一食堂','北区学生公寓','主校区','北区','主校区','','林小满','13800000001',NULL,300,'{"item":"食堂帮带一份午餐","quantity":1,"budget":1600,"substitute":0,"rule":""}','PENDING',0,'sample-9',@qh_now-720000,@qh_now-720000,NULL,NULL),
  ROW(11,'QHMYB79G5E7B749D08',3,NULL,1,'代取快递','EXPRESS','帮取一箱学习用品','中号纸箱，约两公斤。','北门快递中心','材料楼一楼','北门','详细地点接单后可见','主校区','北区','主校区','','许知夏','13800000003',NULL,750,'{"company":"","code":"DEMO-330"}','PENDING',0,'sample-10',@qh_now-600000,@qh_now-600000,NULL,NULL),
  ROW(12,'QHMYB79G5E931FEC0F',2,NULL,3,'代送物品','DELIVERY','羽毛球拍送到体育馆','共两支，球拍在蓝色袋子里。','南区学生公寓','体育馆正门','南区学生公寓','体育馆','主校区','南区','主校区','','陈一舟','13800000002',NULL,300,'{"item":"羽毛球拍送到体育馆","quantity":2,"handover":""}','PENDING',0,'sample-11',@qh_now-480000,@qh_now-480000,NULL,NULL),
  ROW(13,'QHMYB79G5EE3CEA5A6',1,NULL,3,'代送物品','DELIVERY','送一份社团活动资料','文件袋已封好，交给值班同学。','大学生活动中心','信息楼 A 区','大学生活动中心','信息楼','主校区','北区','主校区','','林小满','13800000001',NULL,600,'{"item":"送一份社团活动资料","quantity":1,"handover":""}','PENDING',0,'sample-12',@qh_now-360000,@qh_now-360000,NULL,NULL),
  ROW(14,'QHMYB79G5ED7CD5F7A',3,NULL,2,'代买商品','PURCHASE','帮带一杯燕麦拿铁','大杯少冰，不加糖，到了发消息。','北苑咖啡店','图书馆东门','北苑咖啡店','图书馆','主校区','北区','主校区','','许知夏','13800000003',NULL,450,'{"item":"帮带一杯燕麦拿铁","quantity":1,"budget":2000,"substitute":0,"rule":""}','PENDING',0,'sample-13',@qh_now-240000,@qh_now-240000,NULL,NULL),
  ROW(15,'QHMYB79G5E61F2C162',2,NULL,1,'代取快递','EXPRESS','南门驿站取两个小件','两个轻的小纸箱，请保持外包装完整。','南门菜鸟驿站','润泽公寓 3 栋','南门','润泽公寓','主校区','南区','主校区','','陈一舟','13800000002',NULL,500,'{"company":"","code":"DEMO-334"}','PENDING',0,'sample-14',@qh_now-120000,@qh_now-120000,NULL,NULL)
) AS sample WHERE @qh_empty = 1;

INSERT INTO `events` (`id`,`orderId`,`actor`,`role`,`previous`,`status`,`title`,`remark`,`created`)
SELECT * FROM (VALUES
  ROW(1,1,1,'USER',NULL,'PENDING','已发布订单','',@qh_now-777600000),
  ROW(2,1,2,'RUNNER','PENDING','ACCEPTED','跑腿员已接单','',@qh_now-777480000),
  ROW(3,1,2,'RUNNER','ACCEPTED','IN_PROGRESS','已开始执行','',@qh_now-777420000),
  ROW(4,1,2,'RUNNER','IN_PROGRESS','IN_PROGRESS','已上传取件凭证','',@qh_now-777060000),
  ROW(5,1,2,'RUNNER','IN_PROGRESS','IN_PROGRESS','已上传交付凭证','',@qh_now-776460000),
  ROW(6,1,2,'RUNNER','IN_PROGRESS','WAIT_CONFIRM','已送达，等待确认','',@qh_now-776400000),
  ROW(7,1,1,'USER','WAIT_CONFIRM','COMPLETED','发布者确认完成','',@qh_now-776220000),
  ROW(8,1,1,'USER','COMPLETED','COMPLETED','发布者已评价','',@qh_now-776100000),
  ROW(9,2,2,'USER',NULL,'PENDING','已发布订单','',@qh_now-691200000),
  ROW(10,2,3,'RUNNER','PENDING','ACCEPTED','跑腿员已接单','',@qh_now-691080000),
  ROW(11,2,3,'RUNNER','ACCEPTED','IN_PROGRESS','已开始执行','',@qh_now-691020000),
  ROW(12,2,3,'RUNNER','IN_PROGRESS','IN_PROGRESS','已上传交付凭证','',@qh_now-690060000),
  ROW(13,2,3,'RUNNER','IN_PROGRESS','WAIT_CONFIRM','已送达，等待确认','',@qh_now-690000000),
  ROW(14,2,2,'USER','WAIT_CONFIRM','COMPLETED','发布者确认完成','',@qh_now-689820000),
  ROW(15,2,2,'USER','COMPLETED','COMPLETED','发布者已评价','',@qh_now-689700000),
  ROW(16,3,3,'USER',NULL,'PENDING','已发布订单','',@qh_now-604800000),
  ROW(17,3,3,'USER','PENDING','CANCELLED','发布者取消订单','比赛改期，暂时不用送了。',@qh_now-604500000),
  ROW(18,4,3,'USER',NULL,'PENDING','已发布订单','',@qh_now-518400000),
  ROW(19,4,1,'RUNNER','PENDING','ACCEPTED','跑腿员已接单','',@qh_now-518280000),
  ROW(20,4,1,'RUNNER','ACCEPTED','IN_PROGRESS','已开始执行','',@qh_now-518220000),
  ROW(21,4,1,'RUNNER','IN_PROGRESS','IN_PROGRESS','已上传交付凭证','',@qh_now-517260000),
  ROW(22,4,1,'RUNNER','IN_PROGRESS','WAIT_CONFIRM','已送达，等待确认','',@qh_now-517200000),
  ROW(23,4,3,'USER','WAIT_CONFIRM','COMPLETED','发布者确认完成','',@qh_now-517020000),
  ROW(24,4,3,'USER','COMPLETED','COMPLETED','发布者已评价','',@qh_now-516900000),
  ROW(25,5,1,'USER',NULL,'PENDING','已发布订单','',@qh_now-432000000),
  ROW(26,5,1,'USER','PENDING','CANCELLED','发布者取消订单','已在书包里找到备用笔。',@qh_now-431700000),
  ROW(27,6,2,'USER',NULL,'PENDING','已发布订单','',@qh_now-345600000),
  ROW(28,6,3,'RUNNER','PENDING','ACCEPTED','跑腿员已接单','',@qh_now-345480000),
  ROW(29,6,3,'RUNNER','ACCEPTED','IN_PROGRESS','已开始执行','',@qh_now-345420000),
  ROW(30,6,3,'RUNNER','IN_PROGRESS','IN_PROGRESS','已上传取件凭证','',@qh_now-345060000),
  ROW(31,6,3,'RUNNER','IN_PROGRESS','IN_PROGRESS','已上传交付凭证','',@qh_now-344460000),
  ROW(32,6,3,'RUNNER','IN_PROGRESS','WAIT_CONFIRM','已送达，等待确认','',@qh_now-344400000),
  ROW(33,6,2,'USER','WAIT_CONFIRM','COMPLETED','发布者确认完成','',@qh_now-344220000),
  ROW(34,6,2,'USER','COMPLETED','COMPLETED','发布者已评价','',@qh_now-344100000),
  ROW(35,7,3,'USER',NULL,'PENDING','已发布订单','',@qh_now-259200000),
  ROW(36,7,1,'RUNNER','PENDING','ACCEPTED','跑腿员已接单','',@qh_now-259080000),
  ROW(37,7,1,'RUNNER','ACCEPTED','IN_PROGRESS','已开始执行','',@qh_now-259020000),
  ROW(38,7,1,'RUNNER','IN_PROGRESS','IN_PROGRESS','已上传交付凭证','',@qh_now-258060000),
  ROW(39,7,1,'RUNNER','IN_PROGRESS','WAIT_CONFIRM','已送达，等待确认','',@qh_now-258000000),
  ROW(40,7,3,'USER','WAIT_CONFIRM','COMPLETED','发布者确认完成','',@qh_now-257820000),
  ROW(41,7,3,'USER','COMPLETED','COMPLETED','发布者已评价','',@qh_now-257700000),
  ROW(42,8,2,'USER',NULL,'PENDING','已发布订单','',@qh_now-172800000),
  ROW(43,8,2,'USER','PENDING','CANCELLED','发布者取消订单','室友顺路代取了。',@qh_now-172500000),
  ROW(44,9,1,'USER',NULL,'PENDING','已发布订单','',@qh_now-86400000),
  ROW(45,9,2,'RUNNER','PENDING','ACCEPTED','跑腿员已接单','',@qh_now-86280000),
  ROW(46,9,2,'RUNNER','ACCEPTED','IN_PROGRESS','已开始执行','',@qh_now-86220000),
  ROW(47,9,2,'RUNNER','IN_PROGRESS','IN_PROGRESS','已上传交付凭证','',@qh_now-85260000),
  ROW(48,9,2,'RUNNER','IN_PROGRESS','WAIT_CONFIRM','已送达，等待确认','',@qh_now-85200000),
  ROW(49,9,1,'USER','WAIT_CONFIRM','COMPLETED','发布者确认完成','',@qh_now-85020000),
  ROW(50,9,1,'USER','COMPLETED','COMPLETED','发布者已评价','',@qh_now-84900000),
  ROW(51,10,1,'USER',NULL,'PENDING','已发布订单','',@qh_now-720000),
  ROW(52,11,3,'USER',NULL,'PENDING','已发布订单','',@qh_now-600000),
  ROW(53,12,2,'USER',NULL,'PENDING','已发布订单','',@qh_now-480000),
  ROW(54,13,1,'USER',NULL,'PENDING','已发布订单','',@qh_now-360000),
  ROW(55,14,3,'USER',NULL,'PENDING','已发布订单','',@qh_now-240000),
  ROW(56,15,2,'USER',NULL,'PENDING','已发布订单','',@qh_now-120000)
) AS sample WHERE @qh_empty = 1;

SET @qh_icon0 = FROM_BASE64('iVBORw0KGgoAAAANSUhEUgAAALQAAAC0CAYAAAA9zQYyAAAP40lEQVR4AeydeZAU1R3Hvz2zu8MeI+zFqYuKWhgUFEmiGKs8knikUokYy1REYyWlJtFYplKVq/KHqVITS61oghqMKY2CIRUkUUFIvEjAUFHuSwRcVgJyLQsL7L0z43vD/sae3rmnj9f9flsz87rndb/3+31+n22m3wiGwD9MIEAEWOgAFZNTAVhotiBQBFjoQJWTk2Gh2YFAEWChA1XOXMno0cdC61FnbbJkobUptR6JstB61FmbLFlobUqtR6IstB511iZLFhqANtXWIFEWWoMi65QiC61TtTXIlYXWoMg6pchC61RtDXJloTUosk4p5hFaJxScaxAIsNBBqCLnkCLAQqdQ8EYQCLDQLlQx0frIRPl0YSrtp2ChHVRASpz44Om3EGrZJZ9yW77n4JTaD81CO6CAlFbKKyVGdeMVCIWN5DO53bJL9sljoNJPQGJhoW0spJRUypomsnV8KTeLbaVi2z4LbQPKROsDY/KKbJ1nmNgPjLEewvvFE2Chi2eWOiMp8ra5r8GYtC/10SLVW+AGiS3GSIix5JgFnsmHZSDAQmeAku8tKZ2ULylyTdO1CFca+c7J2y/HkGOx2HlR5TqAhc5Fx9LniMiWOZK/HCy2lUrB+yx0flRwRWRrHHzFthIpaJ+FzoHJE5Gt8bDYViI591noDHiUENkaF4ttJZJxn4U2YVFSZFN8yU0WO4kh2wsLLcj4QmQRZ9rDKvbGX9en9Wu6o7XQCSGB7ctvbotEYted3p54/w8vyZzcDkGl+coTWqVMiohFFl0WH0KCeGX02kPbtxp9nR1FjKDgoRVVIdQ2z5I5ydxkjgpG6XhIWgktiyyLLYve04tZbSvfCK199nHsemsxNrw4F61vvgoW23HnHJ1AC6FJ5PiICe3te/bN2vrKi6FNC57GwS3rEB8YOAk4Hkf7to0s9kkavn0NtNAkcl98ZPtHa9fOWjfvqVDrG6/ixL692QsWZ7Gzw1G/J5BCS5Hjm+cs6tjfc/j915fN2vCXZ0IHNq5GrK+v8Iqw2IWzUujIQAktRe7574NLd2/edXjd3xZcv/PNxcbxvbvLw81iJ/n55SUQQh97+46mA/+4Z9UHy9/r2Pjywmv2b1htDPZ221sDi9j9xzvtHd/t0ayrIvsfrnU7BCfm87XQCVGErnfuX9b6zo5DbatWXty5t80JRuljDom9/vk5aFv+GgIjdveETrECNE8yTU/YX3u+FFpCl/AhilBz2rlXT7nxOxg3/RKEKitdpS9XSTbMfzIgYkfCYh37ZslUspWMXYVp02S+ElpClrAl9CT8ClEEAaKiuganXXIlLrjlbtfFTsTiyeU/FlsUQoGHL4TOJrKVH4ttJVLGvrxY1Db77oqttNCFimwtm7tip8/OV+x0Hm7vKSl0qSJb4bHYViJl7Pvkiq2U0HaJbC0bi20lUsa+Vewdv4uUMZrtpyohtFMiW2mZxR479XMwwhXWQxzbt34UGeg64dhcrgxMYocbjye2PvV0QhGxPRVaQsi0auF0QaTYLZd9SayK3AWvxF7/whPYveJ1+F/sEZWoG307FBHbE6GTIovfagnBvPzmtMjW8Str6+Cd2IPYv/FdsNjWqpS376jQ1tDSRJa/1RXit9t6kAf7LLaN0GVNZW09umK7IrSqIlvLyGJbiZSx75HYjgrtF5GtZWOxrUTK2HdZbEeE9qvI1rKx2FYiZey7JLbtQidW3HsmEtEjkJ+jZBJlMFDlVLPYo6dcKJb7bMeWNdVELJg3j4l47dHuBTddnDXxEjscqEx4PA5tqUbHTmCwt8Sw1DxNin365ddh2s0/gNdiD/bY/N97l4e88LMHetC7bRU6/jlvRCwWn1H4iYUd6YDQQxN3HQL2rQMO7wAGfAp/KBVrUxUdCe/FnoP/r3oLvhG7rwu9W9/B4SV/QtfW1UA8YcVqy75zQlN43e0QC64sNvGwqZV/W33f2lViHVtxsYXIPVtXCpGfRde2tY6JTFidFzo5k/htZLGTJOx+UVZsk8jd28Sf1BAO2J18hvFcEppmFkmx2ATD1lYZsT0SmWC6LDRNy2ITCbtbz8T2WGTi6JHQNL0GYnu0KuKa2IqITEZ5LDSFoY/YTZOnAiH3sDsmtmIik0nukaUZc7bBF/vMq76Kad+6E74VW1GRSSvFhKawgi12ZGQDVBE71lvgl1+Ki0zmKCo0hcdiEwm729RHkXlzsPfdFcgqdu9x9GxenlxHdnP5rdR8FRea0jKJ3b4N6O+ijkC0Xl6x5T9gufe9/2C9VWwp8iYh8mvPoXv7JsFZ1EC8qv7wUugS2AioPUeAAxsBFrsEftlPSYn9wu/Rtvh5HFr8LLp3SJGzn6Nij8+ENiHUSWxT2k5vxvr7cWTPHnT1Df1D8E5PaPP4/hWaQOgg9uzvO74qYgiedZEKjG+oQcvoKKLVVeId/z38LzQx10FssdzXcPZnAEPqB1t+KsMGGqMRTBxdhzFC5mohtS0DezRIcIQmgAEX+6wvX4/zb7od5YpdEwljbH01WprrMKougnA4GCoEIwuS2dwGWOzqxmaUInZlpAr10ark1XhcQy1q5V+6t/Fqb8afvu3eXnCFJoa6iy2EjTbWn7wa10fQUDcCFQG5GlOJzW3whaZsNRO7sroGzaeNx8TmWoyuigXyaowMP/oITcmT2IfeB/qO07uBaOVHkUmXXYlzpk9Fy6gKnDJ4ItBX40xF009ootB7FDi4GQiI2ImeTnSvfwMdS59H7ONdlKV2rb5CU6l9LrZZ5J5W8acO5aVpy0JT4T0Sm6YvtmWRMxNjoa1cFBebRbYWLH2fhU7n8emeYmKzyJ+WJtcWC52LjuzzWGwWWRah8CcLXSgrl8VmkQstTPpxLHQ6j/x7Doud6O5A19plyeU3XrXIXw7rEQoLbQ1VsX0S++AW8QXNsbKDi3cfwYl3l6Bj2Xz0tu0oezxdB2Chy618n5BZSn1AfEkjt4scj0Q+smwe+va0Fnk2H24lwEJbiZS63y++Ri9CbBa5VNC5z2Ohc/MpvjeP2Cxy8UiLOYOFLoZWMcdaxGaRi4FX+rEsdOnsCjtzSGz+jDwcVyhkDCbftfGFhbYRJg/lPQEW2vsacAQ2ElBH6OrRQOUpNqbGQ+lIIKRM0tEWYMYvgLO/CdSOVyYsDsRfBNQRWnIzwkDzRcC0HwFT7gTqJ8t3+ckECiagltDmsEeeBZz7XeCCHwOjZwCGuqHCuR8euUgC6ltSMxY46ybgIvFxZMLlQLi6yBT5cJ0IqC80VaNqJDDxK8Bnfwmc8XUgMop6uGUCKQL+EZpCDlUB4y4VV+yfA+fM5htI4sJtkoD/hE6GLV9E6E3T+AZSouBnioCwIrXt3w26gZz+E2DMxYBcLQH/6EjAv0JnqtaIZmDSDcAM8Tn71C/yDWQmRgF/L1hCU7Eq64CWq5G6gRzRSD3cBpxAMIWmotEN5PSfApNvA+rEt5HUx20gCQRb6FTJDKBhCjD1h8D5d4vt81I9vBEsApoIbSpadKK4Wn8boBvIUKWpkzf9TkA/oali5hvIlmuAilrq4VYxAsWEEyrm4EAeW1EDnHoVkisjk74B8A2kr8vMQlP5QhXAmM+LjyJDN5DR06mHWx8RYKGHFWvoBvL8u4Bp9wKjzhl2BL+hLgGFhFYoFKpX7QRg7Eza49YHBBS0yAfUOERlCbDQypamkMD4GCsBdYTu3AG0b7DGp8B+QoEYOIRCCagjdN8RYPs8YM0DwMf/BmK9hebg8HHiJtHhGXh4+wioIzTl1HcUaFsMrL4f+GgJ0N9JPdwygbwE1BOaQo71AXuXA2seBHb+FejeTz3cMoGsBNQVmkJOxIGDq4H1jwJb5gJHP6AebpnAMALqC20OuXMnsPUZYN3DwKE1QCJm7k3b5h09CfhLaKpRz0FgxwJgtfg4otQNJAXIrVcE/Ck00Ro4htQN5K6Xgb4O6uFWUwL+FpqKJm8g960E1vwG2D4f6NpLPdxqRiAYQqeKJr4EaV8PbHiMbyBTTPTaCJjQpuLxDaQJRqA305ILrtCUpvkGcs+bwGA39XAbQALBF5qKJm8gdy9D8htIvoEkKoFr9RGaShcfAPgGkmgErtVP6FQJTTeQm54AOraIHvGeeOWHfwloLLSpaMfbgG3PAWsfAg78D4jb/n8bM03Gm04SYKHNdHsPAx8uPPk5Owg3kObcNNl2QOjYx4Ldh+Lp38dgF0A3kPKrdf9momzkoaqqgVBFSH7OszVG24U2LnusFf11k5FI3AYkdtoarduDyRvIY7vcnjXQ80mRI01Nf6wfDEerb1ywwu5kbRdaBmhccd+g8YVH/4z+6LmBEFsmxc+yCJhFjs5eeIdxz9K+sgbMcrIjQtNcLDaR0Ld1S2Qi7KjQNAmLTST0ad0Wmci6IjRNppDYFBK3NhPwSmRKw1WhadI0sQ18Dwnspj5u/UnAa5GJmidC0+RJsWc+Mhej6s4Gi01YfNWGKitjkcam+XLVwsmbvUKheCo0BWmcd1+/wWITDl+0KZGjxsjoLQtnO7VqUSwMJYSmoFlsIqFuO0zkW/8lvoVSJ16lhCYsLDaRUKdVXWQiNVxo6lGgZbG9L4JfRCZSSgtNQbLYRMK91m8iExlfCE3BsthEwrnWryITEV8JTUGni524F4nEPurjtjQCfheZsval0BT8SbEffRyh+CQYLDZxKaY1whXxSFPjonpaflNs1aKYXOSxvhZaJiCfxszf9hgzWWzJotCnFFmK3NAQaYrOfukGw+ciU96BEJqSYbGJRPZ2mMg3LzmS/Wj/9QRKaMLPYhOJT9ugi0yZBlJoSo7FBnQRGUM/gRZ6KEfoKLZuIlOttRCaktVBbF1FphprJTQlnSY28DOxjt1OfSdb/73qLjJVTEuhKfmk2Jc+8hBG9Zwh3vOl2EY4nKhqrF+aWn4L2KqFqEtRD62FJlLGeU+eMHwmNokcaakdd8otf7/O0FxkqiULTSRE6wexrSLXfe2VAyJ0fgwRYKGHQJgbFcVmkc0Vyr7NQmdnAxXEZpFzFChDV9FCZxgj8G95ITaLXJpWLHQR3NwQm0UuoiAZDmWhM0DJ95YTYrPI+agX1s9CF8Yp41EWse8TX9AczXhgjjeNinAi0tDwNi2/8apFDlgFdLHQBUDKd8iQ2L9CbUx+QVOQ2CRyzbiRZ0RvXXQli5yPcmH9LHRhnAo6yrjwsaPiC5qcYltFrr5h0UcFDe7+Qb6ckYV2oGyZxGaRHQCdYUgWOgMUu94yi00fLfiKbBfdzOOw0Jm52PquFJtFthVp1sFY6KxouMOPBFhoP1aNY85KgIXOiiZHB3cpS4CFVrY0HFgpBFjoUqjxOcoSYKGVLQ0HVgoBFroUanyOsgRYaGVLw4GVQsBuoUuJgc9hArYRYKFtQ8kDqUCAhVahChyDbQRYaNtQ8kAqEPgEAAD///ouF78AAAAGSURBVAMAGIXf4RWcxksAAAAASUVORK5CYII=');

SET @qh_icon1 = FROM_BASE64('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');

SET @qh_icon2 = FROM_BASE64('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');

INSERT INTO `images` (`id`,`owner`,`mime`,`bytes`,`created`)
SELECT * FROM (VALUES
  ROW(1,2,'image/png',@qh_icon0,@qh_now-777060000),
  ROW(2,2,'image/png',@qh_icon0,@qh_now-776460000),
  ROW(3,3,'image/png',@qh_icon1,@qh_now-690060000),
  ROW(4,1,'image/png',@qh_icon2,@qh_now-517260000),
  ROW(5,3,'image/png',@qh_icon0,@qh_now-345060000),
  ROW(6,3,'image/png',@qh_icon0,@qh_now-344460000),
  ROW(7,1,'image/png',@qh_icon1,@qh_now-258060000),
  ROW(8,2,'image/png',@qh_icon2,@qh_now-85260000)
) AS sample WHERE @qh_empty = 1;

INSERT INTO `attachments` (`id`,`orderId`,`round`,`sender`,`type`,`image`,`remark`,`created`)
SELECT * FROM (VALUES
  ROW(1,1,1,2,'PICKUP',1,'演示凭证，使用业务图标示意',@qh_now-777060000),
  ROW(2,1,1,2,'DELIVERY',2,'演示凭证，使用业务图标示意',@qh_now-776460000),
  ROW(3,2,1,3,'DELIVERY',3,'演示凭证，使用业务图标示意',@qh_now-690060000),
  ROW(4,4,1,1,'DELIVERY',4,'演示凭证，使用业务图标示意',@qh_now-517260000),
  ROW(5,6,1,3,'PICKUP',5,'演示凭证，使用业务图标示意',@qh_now-345060000),
  ROW(6,6,1,3,'DELIVERY',6,'演示凭证，使用业务图标示意',@qh_now-344460000),
  ROW(7,7,1,1,'DELIVERY',7,'演示凭证，使用业务图标示意',@qh_now-258060000),
  ROW(8,9,1,2,'DELIVERY',8,'演示凭证，使用业务图标示意',@qh_now-85260000)
) AS sample WHERE @qh_empty = 1;

INSERT INTO `messages` (`id`,`orderId`,`round`,`sender`,`content`,`image`,`created`)
SELECT * FROM (VALUES
  ROW(1,1,1,2,'我已出发，约十五分钟到北区学生公寓 2 栋。',NULL,@qh_now-777360000),
  ROW(2,1,1,1,'好的，我会提前到门口等你。',NULL,@qh_now-777300000),
  ROW(3,2,1,3,'我已出发，约十五分钟到第二教学楼。',NULL,@qh_now-690960000),
  ROW(4,2,1,2,'好的，我会提前到门口等你。',NULL,@qh_now-690900000),
  ROW(5,4,1,1,'我已出发，约十五分钟到大学生活动中心。',NULL,@qh_now-518160000),
  ROW(6,4,1,3,'好的，我会提前到门口等你。',NULL,@qh_now-518100000),
  ROW(7,6,1,3,'我已出发，约十五分钟到信息楼 A 区。',NULL,@qh_now-345360000),
  ROW(8,6,1,2,'好的，我会提前到门口等你。',NULL,@qh_now-345300000),
  ROW(9,7,1,1,'我已出发，约十五分钟到体育馆。',NULL,@qh_now-258960000),
  ROW(10,7,1,3,'好的，我会提前到门口等你。',NULL,@qh_now-258900000),
  ROW(11,9,1,2,'我已出发，约十五分钟到图书馆东门。',NULL,@qh_now-86160000),
  ROW(12,9,1,1,'好的，我会提前到门口等你。',NULL,@qh_now-86100000)
) AS sample WHERE @qh_empty = 1;

INSERT INTO `evaluations` (`id`,`orderId`,`publisherId`,`runnerId`,`rating`,`content`,`created`,`hidden`)
SELECT * FROM (VALUES
  ROW(1,1,1,2,5,'纸筒保护得很好，图纸没有折痕。',@qh_now-776100000,0),
  ROW(2,2,2,3,4,'本子规格正确，交接顺利。',@qh_now-689700000,0),
  ROW(3,4,3,1,5,'彩排前就送到了，谢谢。',@qh_now-516900000,0),
  ROW(4,6,2,3,5,'到楼下提前联系了，箱子也很完整。',@qh_now-344100000,0),
  ROW(5,7,3,1,4,'纸杯数量正确，已收到。',@qh_now-257700000,0),
  ROW(6,9,1,2,5,'海报完好，交接很准时。',@qh_now-84900000,0)
) AS sample WHERE @qh_empty = 1;

INSERT INTO `credits` (`id`,`userId`,`orderId`,`rule`,`ref`,`delta`,`balance`,`reason`,`created`,`adminId`)
SELECT * FROM (VALUES
  ROW(1,2,1,'COMPLETE','done:1',1,81,'完成订单',@qh_now-776220000,NULL),
  ROW(2,2,1,'FIVE','five:1',2,83,'收到五星评价',@qh_now-776100000,NULL),
  ROW(3,3,2,'COMPLETE','done:2',1,81,'完成订单',@qh_now-689820000,NULL),
  ROW(4,1,4,'COMPLETE','done:4',1,81,'完成订单',@qh_now-517020000,NULL),
  ROW(5,1,4,'FIVE','five:4',2,83,'收到五星评价',@qh_now-516900000,NULL),
  ROW(6,3,6,'COMPLETE','done:6',1,82,'完成订单',@qh_now-344220000,NULL),
  ROW(7,3,6,'FIVE','five:6',2,84,'收到五星评价',@qh_now-344100000,NULL),
  ROW(8,1,7,'COMPLETE','done:7',1,84,'完成订单',@qh_now-257820000,NULL),
  ROW(9,2,9,'COMPLETE','done:9',1,84,'完成订单',@qh_now-85020000,NULL),
  ROW(10,2,9,'FIVE','five:9',2,86,'收到五星评价',@qh_now-84900000,NULL)
) AS sample WHERE @qh_empty = 1;

INSERT INTO `income` (`id`,`orderId`,`runnerId`,`no`,`category`,`amount`,`completed`,`status`,`reversed`,`reason`)
SELECT * FROM (VALUES
  ROW(1,1,2,'QHMYB79G4Z1E57CDAA','代取快递',500,@qh_now-776220000,'VALID',NULL,NULL),
  ROW(2,2,3,'QHMYB79G54A8BEE21F','代买商品',350,@qh_now-689820000,'VALID',NULL,NULL),
  ROW(3,4,1,'QHMYB79G573AE19ACA','代送物品',700,@qh_now-517020000,'VALID',NULL,NULL),
  ROW(4,6,3,'QHMYB79G5901CCB25F','代取快递',800,@qh_now-344220000,'VALID',NULL,NULL),
  ROW(5,7,1,'QHMYB79G5B89079448','代买商品',400,@qh_now-257820000,'VALID',NULL,NULL),
  ROW(6,9,2,'QHMYB79G5C61B7A48E','代送物品',550,@qh_now-85020000,'VALID',NULL,NULL)
) AS sample WHERE @qh_empty = 1;

INSERT INTO `notifications` (`id`,`userId`,`orderId`,`announcementId`,`complaintId`,`type`,`title`,`content`,`created`,`readAt`)
SELECT * FROM (VALUES
  ROW(1,1,1,NULL,NULL,'ORDER','已发布订单','订单 QHMYB79G4Z1E57CDAA',@qh_now-777600000,@qh_now-0),
  ROW(2,1,1,NULL,NULL,'ORDER','跑腿员已接单','订单 QHMYB79G4Z1E57CDAA',@qh_now-777480000,@qh_now-0),
  ROW(3,2,1,NULL,NULL,'ORDER','跑腿员已接单','订单 QHMYB79G4Z1E57CDAA',@qh_now-777480000,@qh_now-0),
  ROW(4,1,1,NULL,NULL,'ORDER','已开始执行','订单 QHMYB79G4Z1E57CDAA',@qh_now-777420000,@qh_now-0),
  ROW(5,2,1,NULL,NULL,'ORDER','已开始执行','订单 QHMYB79G4Z1E57CDAA',@qh_now-777420000,@qh_now-0),
  ROW(6,1,1,NULL,NULL,'MESSAGE','收到新的订单消息','订单 QHMYB79G4Z1E57CDAA',@qh_now-777360000,@qh_now-0),
  ROW(7,2,1,NULL,NULL,'MESSAGE','收到新的订单消息','订单 QHMYB79G4Z1E57CDAA',@qh_now-777300000,@qh_now-0),
  ROW(8,1,1,NULL,NULL,'ORDER','已上传取件凭证','订单 QHMYB79G4Z1E57CDAA',@qh_now-777060000,@qh_now-0),
  ROW(9,2,1,NULL,NULL,'ORDER','已上传取件凭证','订单 QHMYB79G4Z1E57CDAA',@qh_now-777060000,@qh_now-0),
  ROW(10,1,1,NULL,NULL,'ORDER','已上传交付凭证','订单 QHMYB79G4Z1E57CDAA',@qh_now-776460000,@qh_now-0),
  ROW(11,2,1,NULL,NULL,'ORDER','已上传交付凭证','订单 QHMYB79G4Z1E57CDAA',@qh_now-776460000,@qh_now-0),
  ROW(12,1,1,NULL,NULL,'ORDER','已送达，等待确认','订单 QHMYB79G4Z1E57CDAA',@qh_now-776400000,@qh_now-0),
  ROW(13,2,1,NULL,NULL,'ORDER','已送达，等待确认','订单 QHMYB79G4Z1E57CDAA',@qh_now-776400000,@qh_now-0),
  ROW(14,2,NULL,NULL,NULL,'CREDIT','信用分更新','完成订单，当前 81 分',@qh_now-776220000,@qh_now-0),
  ROW(15,1,1,NULL,NULL,'ORDER','发布者确认完成','订单 QHMYB79G4Z1E57CDAA',@qh_now-776220000,@qh_now-0),
  ROW(16,2,1,NULL,NULL,'ORDER','发布者确认完成','订单 QHMYB79G4Z1E57CDAA',@qh_now-776220000,@qh_now-0),
  ROW(17,2,NULL,NULL,NULL,'CREDIT','信用分更新','收到五星评价，当前 83 分',@qh_now-776100000,@qh_now-0),
  ROW(18,1,1,NULL,NULL,'ORDER','发布者已评价','订单 QHMYB79G4Z1E57CDAA',@qh_now-776100000,@qh_now-0),
  ROW(19,2,1,NULL,NULL,'ORDER','发布者已评价','订单 QHMYB79G4Z1E57CDAA',@qh_now-776100000,@qh_now-0),
  ROW(20,2,2,NULL,NULL,'ORDER','已发布订单','订单 QHMYB79G54A8BEE21F',@qh_now-691200000,@qh_now-0),
  ROW(21,2,2,NULL,NULL,'ORDER','跑腿员已接单','订单 QHMYB79G54A8BEE21F',@qh_now-691080000,@qh_now-0),
  ROW(22,3,2,NULL,NULL,'ORDER','跑腿员已接单','订单 QHMYB79G54A8BEE21F',@qh_now-691080000,@qh_now-0),
  ROW(23,2,2,NULL,NULL,'ORDER','已开始执行','订单 QHMYB79G54A8BEE21F',@qh_now-691020000,@qh_now-0),
  ROW(24,3,2,NULL,NULL,'ORDER','已开始执行','订单 QHMYB79G54A8BEE21F',@qh_now-691020000,@qh_now-0),
  ROW(25,2,2,NULL,NULL,'MESSAGE','收到新的订单消息','订单 QHMYB79G54A8BEE21F',@qh_now-690960000,@qh_now-0),
  ROW(26,3,2,NULL,NULL,'MESSAGE','收到新的订单消息','订单 QHMYB79G54A8BEE21F',@qh_now-690900000,@qh_now-0),
  ROW(27,2,2,NULL,NULL,'ORDER','已上传交付凭证','订单 QHMYB79G54A8BEE21F',@qh_now-690060000,@qh_now-0),
  ROW(28,3,2,NULL,NULL,'ORDER','已上传交付凭证','订单 QHMYB79G54A8BEE21F',@qh_now-690060000,@qh_now-0),
  ROW(29,2,2,NULL,NULL,'ORDER','已送达，等待确认','订单 QHMYB79G54A8BEE21F',@qh_now-690000000,@qh_now-0),
  ROW(30,3,2,NULL,NULL,'ORDER','已送达，等待确认','订单 QHMYB79G54A8BEE21F',@qh_now-690000000,@qh_now-0),
  ROW(31,3,NULL,NULL,NULL,'CREDIT','信用分更新','完成订单，当前 81 分',@qh_now-689820000,@qh_now-0),
  ROW(32,2,2,NULL,NULL,'ORDER','发布者确认完成','订单 QHMYB79G54A8BEE21F',@qh_now-689820000,@qh_now-0),
  ROW(33,3,2,NULL,NULL,'ORDER','发布者确认完成','订单 QHMYB79G54A8BEE21F',@qh_now-689820000,@qh_now-0),
  ROW(34,2,2,NULL,NULL,'ORDER','发布者已评价','订单 QHMYB79G54A8BEE21F',@qh_now-689700000,@qh_now-0),
  ROW(35,3,2,NULL,NULL,'ORDER','发布者已评价','订单 QHMYB79G54A8BEE21F',@qh_now-689700000,@qh_now-0),
  ROW(36,3,3,NULL,NULL,'ORDER','已发布订单','订单 QHMYB79G56EC0EF307',@qh_now-604800000,@qh_now-0),
  ROW(37,3,3,NULL,NULL,'ORDER','发布者取消订单','订单 QHMYB79G56EC0EF307',@qh_now-604500000,@qh_now-0),
  ROW(38,3,4,NULL,NULL,'ORDER','已发布订单','订单 QHMYB79G573AE19ACA',@qh_now-518400000,@qh_now-0),
  ROW(39,3,4,NULL,NULL,'ORDER','跑腿员已接单','订单 QHMYB79G573AE19ACA',@qh_now-518280000,@qh_now-0),
  ROW(40,1,4,NULL,NULL,'ORDER','跑腿员已接单','订单 QHMYB79G573AE19ACA',@qh_now-518280000,@qh_now-0),
  ROW(41,3,4,NULL,NULL,'ORDER','已开始执行','订单 QHMYB79G573AE19ACA',@qh_now-518220000,@qh_now-0),
  ROW(42,1,4,NULL,NULL,'ORDER','已开始执行','订单 QHMYB79G573AE19ACA',@qh_now-518220000,@qh_now-0),
  ROW(43,3,4,NULL,NULL,'MESSAGE','收到新的订单消息','订单 QHMYB79G573AE19ACA',@qh_now-518160000,@qh_now-0),
  ROW(44,1,4,NULL,NULL,'MESSAGE','收到新的订单消息','订单 QHMYB79G573AE19ACA',@qh_now-518100000,@qh_now-0),
  ROW(45,3,4,NULL,NULL,'ORDER','已上传交付凭证','订单 QHMYB79G573AE19ACA',@qh_now-517260000,@qh_now-0),
  ROW(46,1,4,NULL,NULL,'ORDER','已上传交付凭证','订单 QHMYB79G573AE19ACA',@qh_now-517260000,@qh_now-0),
  ROW(47,3,4,NULL,NULL,'ORDER','已送达，等待确认','订单 QHMYB79G573AE19ACA',@qh_now-517200000,@qh_now-0),
  ROW(48,1,4,NULL,NULL,'ORDER','已送达，等待确认','订单 QHMYB79G573AE19ACA',@qh_now-517200000,@qh_now-0),
  ROW(49,1,NULL,NULL,NULL,'CREDIT','信用分更新','完成订单，当前 81 分',@qh_now-517020000,@qh_now-0),
  ROW(50,3,4,NULL,NULL,'ORDER','发布者确认完成','订单 QHMYB79G573AE19ACA',@qh_now-517020000,@qh_now-0),
  ROW(51,1,4,NULL,NULL,'ORDER','发布者确认完成','订单 QHMYB79G573AE19ACA',@qh_now-517020000,@qh_now-0),
  ROW(52,1,NULL,NULL,NULL,'CREDIT','信用分更新','收到五星评价，当前 83 分',@qh_now-516900000,@qh_now-0),
  ROW(53,3,4,NULL,NULL,'ORDER','发布者已评价','订单 QHMYB79G573AE19ACA',@qh_now-516900000,@qh_now-0),
  ROW(54,1,4,NULL,NULL,'ORDER','发布者已评价','订单 QHMYB79G573AE19ACA',@qh_now-516900000,@qh_now-0),
  ROW(55,1,5,NULL,NULL,'ORDER','已发布订单','订单 QHMYB79G593E6B4BDD',@qh_now-432000000,@qh_now-0),
  ROW(56,1,5,NULL,NULL,'ORDER','发布者取消订单','订单 QHMYB79G593E6B4BDD',@qh_now-431700000,@qh_now-0),
  ROW(57,2,6,NULL,NULL,'ORDER','已发布订单','订单 QHMYB79G5901CCB25F',@qh_now-345600000,@qh_now-0),
  ROW(58,2,6,NULL,NULL,'ORDER','跑腿员已接单','订单 QHMYB79G5901CCB25F',@qh_now-345480000,@qh_now-0),
  ROW(59,3,6,NULL,NULL,'ORDER','跑腿员已接单','订单 QHMYB79G5901CCB25F',@qh_now-345480000,@qh_now-0),
  ROW(60,2,6,NULL,NULL,'ORDER','已开始执行','订单 QHMYB79G5901CCB25F',@qh_now-345420000,@qh_now-0),
  ROW(61,3,6,NULL,NULL,'ORDER','已开始执行','订单 QHMYB79G5901CCB25F',@qh_now-345420000,@qh_now-0),
  ROW(62,2,6,NULL,NULL,'MESSAGE','收到新的订单消息','订单 QHMYB79G5901CCB25F',@qh_now-345360000,@qh_now-0),
  ROW(63,3,6,NULL,NULL,'MESSAGE','收到新的订单消息','订单 QHMYB79G5901CCB25F',@qh_now-345300000,@qh_now-0),
  ROW(64,2,6,NULL,NULL,'ORDER','已上传取件凭证','订单 QHMYB79G5901CCB25F',@qh_now-345060000,@qh_now-0),
  ROW(65,3,6,NULL,NULL,'ORDER','已上传取件凭证','订单 QHMYB79G5901CCB25F',@qh_now-345060000,@qh_now-0),
  ROW(66,2,6,NULL,NULL,'ORDER','已上传交付凭证','订单 QHMYB79G5901CCB25F',@qh_now-344460000,@qh_now-0),
  ROW(67,3,6,NULL,NULL,'ORDER','已上传交付凭证','订单 QHMYB79G5901CCB25F',@qh_now-344460000,@qh_now-0),
  ROW(68,2,6,NULL,NULL,'ORDER','已送达，等待确认','订单 QHMYB79G5901CCB25F',@qh_now-344400000,@qh_now-0),
  ROW(69,3,6,NULL,NULL,'ORDER','已送达，等待确认','订单 QHMYB79G5901CCB25F',@qh_now-344400000,@qh_now-0),
  ROW(70,3,NULL,NULL,NULL,'CREDIT','信用分更新','完成订单，当前 82 分',@qh_now-344220000,@qh_now-0),
  ROW(71,2,6,NULL,NULL,'ORDER','发布者确认完成','订单 QHMYB79G5901CCB25F',@qh_now-344220000,@qh_now-0),
  ROW(72,3,6,NULL,NULL,'ORDER','发布者确认完成','订单 QHMYB79G5901CCB25F',@qh_now-344220000,@qh_now-0),
  ROW(73,3,NULL,NULL,NULL,'CREDIT','信用分更新','收到五星评价，当前 84 分',@qh_now-344100000,@qh_now-0),
  ROW(74,2,6,NULL,NULL,'ORDER','发布者已评价','订单 QHMYB79G5901CCB25F',@qh_now-344100000,@qh_now-0),
  ROW(75,3,6,NULL,NULL,'ORDER','发布者已评价','订单 QHMYB79G5901CCB25F',@qh_now-344100000,@qh_now-0),
  ROW(76,3,7,NULL,NULL,'ORDER','已发布订单','订单 QHMYB79G5B89079448',@qh_now-259200000,@qh_now-0),
  ROW(77,3,7,NULL,NULL,'ORDER','跑腿员已接单','订单 QHMYB79G5B89079448',@qh_now-259080000,@qh_now-0),
  ROW(78,1,7,NULL,NULL,'ORDER','跑腿员已接单','订单 QHMYB79G5B89079448',@qh_now-259080000,@qh_now-0),
  ROW(79,3,7,NULL,NULL,'ORDER','已开始执行','订单 QHMYB79G5B89079448',@qh_now-259020000,@qh_now-0),
  ROW(80,1,7,NULL,NULL,'ORDER','已开始执行','订单 QHMYB79G5B89079448',@qh_now-259020000,@qh_now-0),
  ROW(81,3,7,NULL,NULL,'MESSAGE','收到新的订单消息','订单 QHMYB79G5B89079448',@qh_now-258960000,@qh_now-0),
  ROW(82,1,7,NULL,NULL,'MESSAGE','收到新的订单消息','订单 QHMYB79G5B89079448',@qh_now-258900000,@qh_now-0),
  ROW(83,3,7,NULL,NULL,'ORDER','已上传交付凭证','订单 QHMYB79G5B89079448',@qh_now-258060000,@qh_now-0),
  ROW(84,1,7,NULL,NULL,'ORDER','已上传交付凭证','订单 QHMYB79G5B89079448',@qh_now-258060000,@qh_now-0),
  ROW(85,3,7,NULL,NULL,'ORDER','已送达，等待确认','订单 QHMYB79G5B89079448',@qh_now-258000000,@qh_now-0),
  ROW(86,1,7,NULL,NULL,'ORDER','已送达，等待确认','订单 QHMYB79G5B89079448',@qh_now-258000000,@qh_now-0),
  ROW(87,1,NULL,NULL,NULL,'CREDIT','信用分更新','完成订单，当前 84 分',@qh_now-257820000,@qh_now-0),
  ROW(88,3,7,NULL,NULL,'ORDER','发布者确认完成','订单 QHMYB79G5B89079448',@qh_now-257820000,@qh_now-0),
  ROW(89,1,7,NULL,NULL,'ORDER','发布者确认完成','订单 QHMYB79G5B89079448',@qh_now-257820000,@qh_now-0),
  ROW(90,3,7,NULL,NULL,'ORDER','发布者已评价','订单 QHMYB79G5B89079448',@qh_now-257700000,@qh_now-0),
  ROW(91,1,7,NULL,NULL,'ORDER','发布者已评价','订单 QHMYB79G5B89079448',@qh_now-257700000,@qh_now-0),
  ROW(92,2,8,NULL,NULL,'ORDER','已发布订单','订单 QHMYB79G5C4F1C7F9C',@qh_now-172800000,@qh_now-0),
  ROW(93,2,8,NULL,NULL,'ORDER','发布者取消订单','订单 QHMYB79G5C4F1C7F9C',@qh_now-172500000,@qh_now-0),
  ROW(94,1,9,NULL,NULL,'ORDER','已发布订单','订单 QHMYB79G5C61B7A48E',@qh_now-86400000,@qh_now-0),
  ROW(95,1,9,NULL,NULL,'ORDER','跑腿员已接单','订单 QHMYB79G5C61B7A48E',@qh_now-86280000,@qh_now-0),
  ROW(96,2,9,NULL,NULL,'ORDER','跑腿员已接单','订单 QHMYB79G5C61B7A48E',@qh_now-86280000,@qh_now-0),
  ROW(97,1,9,NULL,NULL,'ORDER','已开始执行','订单 QHMYB79G5C61B7A48E',@qh_now-86220000,@qh_now-0),
  ROW(98,2,9,NULL,NULL,'ORDER','已开始执行','订单 QHMYB79G5C61B7A48E',@qh_now-86220000,@qh_now-0),
  ROW(99,1,9,NULL,NULL,'MESSAGE','收到新的订单消息','订单 QHMYB79G5C61B7A48E',@qh_now-86160000,@qh_now-0),
  ROW(100,2,9,NULL,NULL,'MESSAGE','收到新的订单消息','订单 QHMYB79G5C61B7A48E',@qh_now-86100000,@qh_now-0),
  ROW(101,1,9,NULL,NULL,'ORDER','已上传交付凭证','订单 QHMYB79G5C61B7A48E',@qh_now-85260000,@qh_now-0),
  ROW(102,2,9,NULL,NULL,'ORDER','已上传交付凭证','订单 QHMYB79G5C61B7A48E',@qh_now-85260000,@qh_now-0),
  ROW(103,1,9,NULL,NULL,'ORDER','已送达，等待确认','订单 QHMYB79G5C61B7A48E',@qh_now-85200000,@qh_now-0),
  ROW(104,2,9,NULL,NULL,'ORDER','已送达，等待确认','订单 QHMYB79G5C61B7A48E',@qh_now-85200000,@qh_now-0),
  ROW(105,2,NULL,NULL,NULL,'CREDIT','信用分更新','完成订单，当前 84 分',@qh_now-85020000,@qh_now-0),
  ROW(106,1,9,NULL,NULL,'ORDER','发布者确认完成','订单 QHMYB79G5C61B7A48E',@qh_now-85020000,@qh_now-0),
  ROW(107,2,9,NULL,NULL,'ORDER','发布者确认完成','订单 QHMYB79G5C61B7A48E',@qh_now-85020000,@qh_now-0),
  ROW(108,2,NULL,NULL,NULL,'CREDIT','信用分更新','收到五星评价，当前 86 分',@qh_now-84900000,@qh_now-0),
  ROW(109,1,9,NULL,NULL,'ORDER','发布者已评价','订单 QHMYB79G5C61B7A48E',@qh_now-84900000,@qh_now-0),
  ROW(110,2,9,NULL,NULL,'ORDER','发布者已评价','订单 QHMYB79G5C61B7A48E',@qh_now-84900000,@qh_now-0),
  ROW(111,1,10,NULL,NULL,'ORDER','已发布订单','订单 QHMYB79G5ED5187BF0',@qh_now-720000,NULL),
  ROW(112,3,11,NULL,NULL,'ORDER','已发布订单','订单 QHMYB79G5E7B749D08',@qh_now-600000,NULL),
  ROW(113,2,12,NULL,NULL,'ORDER','已发布订单','订单 QHMYB79G5E931FEC0F',@qh_now-480000,NULL),
  ROW(114,1,13,NULL,NULL,'ORDER','已发布订单','订单 QHMYB79G5EE3CEA5A6',@qh_now-360000,NULL),
  ROW(115,3,14,NULL,NULL,'ORDER','已发布订单','订单 QHMYB79G5ED7CD5F7A',@qh_now-240000,NULL),
  ROW(116,2,15,NULL,NULL,'ORDER','已发布订单','订单 QHMYB79G5E61F2C162',@qh_now-120000,NULL)
) AS sample WHERE @qh_empty = 1;

INSERT INTO `message_rounds` (`id`,`round`)
SELECT * FROM (VALUES
  ROW(6,1),
  ROW(7,1),
  ROW(25,1),
  ROW(26,1),
  ROW(43,1),
  ROW(44,1),
  ROW(62,1),
  ROW(63,1),
  ROW(81,1),
  ROW(82,1),
  ROW(99,1),
  ROW(100,1)
) AS sample WHERE @qh_empty = 1;

SET @qh_finish = 'ROLLBACK';

SET @qh_finish = IF(@qh_empty = 1
  AND (SELECT COUNT(*) FROM `categories`) = 3
  AND (SELECT COUNT(*) FROM `users`) = 3
  AND (SELECT COUNT(*) FROM `addresses`) = 3
  AND (SELECT COUNT(*) FROM `applications`) = 3
  AND (SELECT COUNT(*) FROM `orders`) = 15
  AND (SELECT COUNT(*) FROM `events`) = 56
  AND (SELECT COUNT(*) FROM `images`) = 8
  AND (SELECT COUNT(*) FROM `attachments`) = 8
  AND (SELECT COUNT(*) FROM `messages`) = 12
  AND (SELECT COUNT(*) FROM `evaluations`) = 6
  AND (SELECT COUNT(*) FROM `credits`) = 10
  AND (SELECT COUNT(*) FROM `income`) = 6
  AND (SELECT COUNT(*) FROM `notifications`) = 116
  AND (SELECT COUNT(*) FROM `message_rounds`) = 12
  AND (SELECT COUNT(*) FROM images WHERE LENGTH(bytes)>0) = 8, 'COMMIT', 'ROLLBACK');

PREPARE qh_finish_stmt FROM @qh_finish;

EXECUTE qh_finish_stmt;

DEALLOCATE PREPARE qh_finish_stmt;

SELECT DATABASE() AS db_name, @qh_finish AS seed_result, (SELECT COUNT(*) FROM users) AS users_total, (SELECT COUNT(*) FROM orders) AS orders_total;
