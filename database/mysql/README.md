# 微信校园跑腿平台 MySQL 与 Navicat 操作指南

小程序通过 HTTP 调用 Spring Boot 接口，后端通过 HikariCP 和 Connector/J 连接 MySQL 8.0。Navicat 负责创建数据库、执行 SQL、查看表和核验订单。小程序只保存服务地址和登录令牌。MySQL 密码仅保存在运行后端的电脑上。

[可搜索的 MySQL 设计图与字段字典](MySQL数据库设计.html)　[建表脚本](01-schema.sql)　[订单核验](02-order-check.sql)　[查询示例](03-check.sql)

## 第一步　在 Navicat 里建库

1. 打开你已有的 MySQL 连接。若尚未配置，选择新建 MySQL 连接，本机常用地址为 127.0.0.1、端口为 3306。使用自己的数据库账号测试连接。
2. 打开查询窗口，执行 [00-create-demo.sql](00-create-demo.sql)。它会创建演示库 `qinghe_demo`。若已存在同名且用于其他项目的库，另建空库并在下一步配置同名的 MYSQL_DEMO_DATABASE。
3. 刷新连接，双击打开刚创建的库。在该库上使用“运行 SQL 文件”，选择 [01-schema.sql](01-schema.sql)，编码选 UTF-8。也可以把文件内容粘贴到该库的新查询窗口，执行全部语句。只需要执行一次。
4. 刷新表列表，检查 27 张表是否出现。运行 [03-check.sql](03-check.sql) 可查看当前库名、版本、表数和外键数。若希望预置 15 笔订单，在首次启动前执行下一节的 04 脚本。已有数据请跳过。

建表账号需有建库、建表、建索引和外键相关权限。后端运行账号建议仅授予目标数据库的 SELECT、INSERT、UPDATE、DELETE。可在 Navicat 的用户管理中建立专用账号。请区别 MySQL 用户、小程序用户和后台管理员。

### 可选　先在 Navicat 查看演示数据

仅限 MySQL 8.0.19 及以上版本的本地空库 `qinghe_demo`。在已执行建表脚本的库中新建查询，使用 UTF-8 打开并完整运行 [04-demo-data.sql](04-demo-data.sql)。脚本使用事务，检查目标库、空表和写入行数。运行时请使用新查询窗口，以免影响同一连接上的其他事务。若演示服务已经初始化过，无需再执行此脚本。

- `seed_result` 为 `COMMIT` 时，刷新表数据。可看到 3 名虚构用户、3 个分类、15 笔订单（6 待接单、6 已完成、3 已取消）、8 张示意凭证、12 条聊天消息、6 条评价和 6 笔收入，共 33 元。
- `ROLLBACK` 表示本次没有提交。请核对库名和已有记录，保留已有数据。若执行中断，请在同一窗口执行 `ROLLBACK;` 再检查报错。
- [02-order-check.sql](02-order-check.sql) 用于逐单核验，正常时每行的 `issue` 为空。任务大厅会排除本人发布的订单，前三名用户登录后各能看见其余 4 笔待接单。

导入脚本不包含数据库密码、后台管理员或会话。按下文配置后端并首次启动演示服务，系统会补齐管理员和服务指南公告，保留预先导入的订单。仅连接 Navicat 无法让小程序自动切换数据库。

## 第二步　配置后端

使用 JDK 17 至 25 和 Maven 3.9。在项目根目录执行以下命令，已有配置可直接打开编辑。

```powershell
if (!(Test-Path -LiteralPath '.env.mysql')) {
  Copy-Item -LiteralPath '.env.mysql.example' -Destination '.env.mysql'
}
```

用文本编辑器打开 `.env.mysql`。请把用户名和密码改为实际授权账号，保留密码两侧的引号。

```dotenv
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_USER=qinghe_app
MYSQL_PASSWORD="填写本机数据库密码"
MYSQL_DEMO_DATABASE=qinghe_demo
MYSQL_DATABASE=qinghe_campus
PORT=8787
```

如果本机使用缓存式认证并出现公钥提示，可在 Navicat 中查询 `SHOW VARIABLES LIKE 'datadir';` 和 `SHOW VARIABLES LIKE 'caching_sha2_password_public_key_path';`。在本机可信 MySQL 安装目录确认服务器公钥文件位置，将其绝对路径填入 `MYSQL_SERVER_PUBLIC_KEY`，例如 `"C:/ProgramData/MySQL/MySQL Server 8.0/Data/public_key.pem"`，以你的路径为准。请勿复制私钥。远程数据库通过受信任的 CA 和匹配证书的主机名连接，可设置 `MYSQL_SSL_CA`。

## 第三步　启动和确认

如果 8787 已被占用，先检查下方配置接口。正在运行的演示服务可以直接使用。需要重启时，请在对应终端按 Ctrl+C。后台运行的服务可用以下命令核对进程号和启动命令。不要停止 MySQL 服务。

```powershell
$listener=Get-NetTCPConnection -State Listen -LocalPort 8787 -ErrorAction SilentlyContinue
if ($listener) {
  Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)" |
    Select-Object ProcessId,CommandLine
}
```

确认后双击项目根目录的 [demo.cmd](../../demo.cmd)。旧入口 `mysql-demo.cmd` 会转到同一启动脚本。首次运行会使用 Maven 构建 Java 服务。也可以在根目录执行以下命令。

```powershell
.\scripts\campus.cmd build
.\scripts\campus.cmd demo
```

打开 [配置接口](http://127.0.0.1:8787/api/config)。看到 `"backend":"spring-boot"`、`"database":"mysql"` 和 `"demo":true` 才表示已连接 MySQL 演示库。如不一致，请核对本机端口与进程。

在微信开发者工具导入包含 app.json 的根目录，选择普通编译。小程序在 [utils/config.js](../../utils/config.js) 读取 `http://127.0.0.1:8787/api`。切换数据库后请重新登录。若修改 PORT，请同步修改小程序 baseURL 和浏览器地址。

## 第四步　用订单验证

1. 在微信开发者工具登录林小满，发布一笔代取快递，报酬填 5.50 元，记下返回的订单编号。
2. 在 [浏览器演示端](http://127.0.0.1:8787/) 登录陈一舟，接取同一单、开始执行、上传取件和交付凭证、提交完成。
3. 林小满确认并评价。Navicat 再次运行 [03-check.sql](03-check.sql)，可按订单编号查看状态记录。金额按分保存，所以订单和账单中的 550 表示 5.50 元。
4. [管理台数据库核验](http://127.0.0.1:8787/admin/#reconciliation) 可按完整订单编号查询。管理员为 admin，演示初始密码在 data/demo-admin.txt，修改后以新密码为准。
5. 后台备份输出 `backups/*.sql`，包含本项目的表结构、图片和业务记录，跳过登录会话。只在新建空库恢复。请妥善保管备份，勿与源码一起公开。

## 后端如何写

以接单为例，前端在详情页通过公共请求模块调用以下代码。

```js
const {post} = require('../../utils/lib')
async function accept(orderId) {
  return post('/orders/' + orderId + '/accept', {})
}
```

[HTTP 入口](../../backend/src/main/java/com/qinghe/campus/WebConfig.java) 校验令牌并检查访问权限，[订单模块](../../backend/src/main/java/com/qinghe/campus/OrderService.java) 从会话取得接单人，核对发布人、接单资格、过期时间和当前状态。[MySQL 数据层](../../backend/src/main/java/com/qinghe/campus/CampusMapper.java) 通过 Spring 管理的同一事务执行订单行锁与参数化更新。下面是精简的事务示例。实际业务还在同一事务写入时间线、通知和推荐归因。

```sql
START TRANSACTION;
SELECT id, publisherId, status, `round` FROM orders WHERE id = ? FOR UPDATE;
-- 服务端根据查询结果和会话核验接单资格
UPDATE orders
SET status='ACCEPTED', runnerId=?, `round`=`round`+1, updated=?
WHERE id=? AND status='PENDING' AND publisherId<>? AND `round`=?;
-- 影响一行且关联记录写入成功才提交，其他情况回滚
COMMIT;
```

问号由驱动绑定参数。这段用于理解并发控制，日常演示请通过小程序操作，避免直接改表导致关联记录不一致。

## 数据库怎样拆表

|业务|表|设计理由|
|---|---|---|
|身份|users、admins、sessions、applications、addresses|同一同学可发布和接单。接单需通过审核，地址可有多条，默认地址最多一条|
|任务|categories、orders、events、alerts|发布者必填，接单人初始为空。订单保留地址和分类快照。状态变化写入事件|
|履约|attachments、removed_proofs、images、image_files|凭证绑定订单和接单轮次。MySQL 图片保存在 images.bytes，image_files 用于与文件存储结构兼容|
|沟通|messages、message_rounds、notifications、announcements|按订单和轮次隔离消息，未读状态按接收用户保存|
|评价与收入|evaluations、income|两个表分别对 orderId 建唯一键，防止一单重复评价或入账|
|投诉与信用|complaints、complaint_runners、credits、appeals|保留投诉当时的承接者以及分数变化，申诉关联原流水|
|管理和推荐|audit、settings、preferences、impressions|保留操作记录、配置、个人偏好及推荐统计依据|

订单状态按待接单、已接单、执行中、待确认、已完成推进。取消和过期是独立终态。约定报酬用于记账，平台不执行转账。用户地址、手机号、取件码、身份材料和数据库连接密码都不应出现在公开列表。

## 正式模式和测试

正式运行前另建 `qinghe_campus`，在该库执行同一份建表脚本，使用独立正式库账号，设置 ADMIN_PASSWORD、WX_APP_ID 和 WX_APP_SECRET 后执行 `npm.cmd run start:mysql`。正式模式不开放演示身份。手机真机需能访问的 HTTPS 域名和微信端配置，本机回环地址只适用于电脑上的模拟器。

执行 `npm.cmd run test:mysql` 可用本机 mysqld 创建独立临时测试实例，验证建表、接口、并发、备份恢复和接口文档。它不使用 .env.mysql 的连接信息。日常使用已安装的 MySQL 服务时无需运行此命令。
