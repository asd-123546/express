# 微信校园跑腿平台 MySQL 与 Navicat 操作指南

小程序通过 HTTP 调用 Node.js 接口，后端使用 mysql2 连接 MySQL 8.0。Navicat 负责创建数据库、执行 SQL、查看表和核验订单。小程序只保存服务地址和登录令牌。MySQL 密码仅保存在运行后端的电脑上。

[可搜索的 MySQL 设计图与字段字典](MySQL数据库设计.html)　[建表脚本](01-schema.sql)　[订单核验](02-order-check.sql)　[查询示例](03-check.sql)

## 第一步　在 Navicat 里建库

1. 打开你已有的 MySQL 连接。若尚未配置，选择新建 MySQL 连接，本机常用地址为 127.0.0.1、端口为 3306。使用自己的数据库账号测试连接。
2. 打开查询窗口，执行 [00-create-demo.sql](00-create-demo.sql)。它会创建演示库 `qinghe_demo`。若已存在同名且用于其他项目的库，另建空库并在下一步配置同名的 MYSQL_DEMO_DATABASE。
3. 刷新连接，双击打开刚创建的库。在该库上使用“运行 SQL 文件”，选择 [01-schema.sql](01-schema.sql)，编码选 UTF-8。也可以把文件内容粘贴到该库的新查询窗口，执行全部语句。只需要执行一次。
4. 刷新表列表，检查 27 张表是否出现。运行 [03-check.sql](03-check.sql) 可查看当前库名、版本、表数和外键数。空库尚无订单，首次启动演示服务才会写入演示用户、分类和订单。

建表账号需有建库、建表、建索引和外键相关权限。后端运行账号建议仅授予目标数据库的 SELECT、INSERT、UPDATE、DELETE。可在 Navicat 的用户管理中建立专用账号。请区别 MySQL 用户、小程序用户和后台管理员。

## 第二步　配置后端

使用 Node.js 24.15。在项目根目录执行以下命令，已有配置可直接打开编辑。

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

若以前打开的 SQLite 演示服务仍占用 8787，请先在对应终端按 Ctrl+C。后台运行的服务可用以下命令核对进程号和启动命令，只停止本项目旧的 `node server/main.mjs --demo` 进程。请保留 MySQL 服务。

```powershell
$listener=Get-NetTCPConnection -State Listen -LocalPort 8787 -ErrorAction SilentlyContinue
if ($listener) {
  Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)" |
    Select-Object ProcessId,CommandLine
}
```

确认后双击项目根目录的 [mysql-demo.cmd](../../mysql-demo.cmd)。首次运行会按锁文件安装依赖。也可以在根目录执行以下命令。

```powershell
npm.cmd ci --ignore-scripts
npm.cmd run demo:mysql
```

打开 [配置接口](http://127.0.0.1:8787/api/config)。看到 `"database":"mysql"` 和 `"demo":true` 才表示已连接 MySQL 演示库。如果显示 sqlite 或缺少 database 字段，请检查是否仍在访问旧进程。原来的 `demo.cmd` 仍用于 SQLite，两种模式各自保留数据。

在微信开发者工具导入包含 app.json 的根目录，选择普通编译。小程序在 [utils/config.js](../../utils/config.js) 读取 `http://127.0.0.1:8787/api`。切换数据库后请重新登录。旧 SQLite 中的订单、账号和图片不会自动复制到 MySQL。若想让旧服务继续运行，可以把 MySQL 版 PORT 改成 8788，同时把小程序 baseURL 和浏览器访问地址改用 8788。

## 第四步　用订单验证

1. 在微信开发者工具登录林小满，发布一笔代取快递，报酬填 5.50 元，记下返回的订单编号。
2. 在 [浏览器演示端](http://127.0.0.1:8787/) 登录陈一舟，接取同一单、开始执行、上传取件和交付凭证、提交完成。
3. 林小满确认并评价。Navicat 再次运行 [03-check.sql](03-check.sql)，可按订单编号查看状态记录。金额按分保存，所以订单和账单中的 550 表示 5.50 元。
4. [管理台数据库核验](http://127.0.0.1:8787/admin/#reconciliation) 可按完整订单编号查询。管理员为 admin，演示初始密码在 data/demo-admin.txt，修改后以新密码为准。
5. 后台备份输出 `backups/*.sql`，包含本项目的表结构、图片和业务记录，跳过登录会话。只在新建空库恢复。请妥善保管备份，旧版 SQLite 恢复命令不适用于 MySQL。

## 后端如何写

以接单为例，前端在详情页通过公共请求模块调用以下代码。

```js
const {post} = require('../../utils/lib')
async function accept(orderId) {
  return post('/orders/' + orderId + '/accept', {})
}
```

[HTTP 入口](../../server/app.mjs) 校验令牌并选择事务，[订单模块](../../server/orders.mjs) 从会话取得接单人，核对发布人、接单资格、过期时间和当前状态。[MySQL 数据层](../../server/mysql.mjs) 从连接池借出同一个连接，执行订单行锁、参数化更新及提交或回滚。下面是精简的事务示例。实际业务还在同一事务写入时间线、通知和推荐归因。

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

正式运行前另建 `qinghe_campus`，在该库执行同一份建表脚本，设置 ADMIN_PASSWORD、WX_APP_ID 和 WX_APP_SECRET 后执行 `npm.cmd run start:mysql`。正式模式不开放演示身份。手机真机需能访问的 HTTPS 域名和微信端配置，本机回环地址只适用于电脑上的模拟器。

执行 `npm.cmd run test:mysql` 可用本机 mysqld 创建独立临时测试实例，验证建表、接口、并发、备份恢复和重启。它不使用 .env.mysql 的连接信息。日常使用已安装的 MySQL 服务时无需运行此命令。
