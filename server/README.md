# 校园跑腿平台后端设计

## MySQL 运行模式

按 [Navicat 接入说明](../database/mysql/README.md) 建库。执行 `npm.cmd run demo:mysql` 后，服务从 [mysql.mjs](mysql.mjs) 取得连接池，每个写事务使用同一连接，执行 InnoDB 行锁和参数化 SQL。小程序和管理网页使用原有接口。下文 SQLite 运行与验证命令适用于兼容模式。

后端由 Node.js 独立运行。微信小程序和管理员网页使用同一组 HTTP 接口。服务端从登录会话确认身份，检查订单状态，写入 SQLite，并通过受控接口读取私有图片。无需启动微信开发者工具即可独立测试全部后端主流程。

## 运行和定位

使用 Node.js 24.15。在项目根目录执行 `node server/main.mjs --demo` 或双击 `demo.cmd`。默认只监听本机 8787 端口。打开 [配置接口](http://127.0.0.1:8787/api/config) 可确认服务响应，登录 [管理台](http://127.0.0.1:8787/admin/#reconciliation) 查看数据库核验。正式环境使用独立的库和微信登录，配置见 [项目说明](../README.md)。

|职责|实现文件|关键入口|
|---|---|---|
|服务启动|[main.mjs](main.mjs)|区分演示库和正式库，读取环境配置并监听端口|
|路由与会话|[app.mjs](app.mjs)、[users.mjs](users.mjs)|application 注册接口，authenticate 校验会话、角色与可用状态，login 创建会话|
|数据库连接|[core.mjs](core.mjs)、[schema.sql](schema.sql)|database 创建表和索引、升级旧库，transaction 控制提交与回滚|
|订单业务|[orders.mjs](orders.mjs)|createOrder 保存地址快照，transition 执行状态机，proof 和 messages 校验轮次|
|审核与信用|[platform.mjs](platform.mjs)、[policy.mjs](policy.mjs)|申请审核、计分及申诉、接单资格、超时检查、后台配置|
|推荐和统计|[recommend.mjs](recommend.mjs)、[stats.mjs](stats.mjs)|评分排序、分类汇总、完成率和排行|
|后台与数据核验|[admin.mjs](admin.mjs)、[reconciliation.mjs](reconciliation.mjs)|异常处理、审计、分页核对关联记录|
|图片和备份|[storage.mjs](storage.mjs)|私有图片存取、孤立文件清理和含图片的单文件备份|

[字段及接口目录](../database/数据库设计.html) 列出注册的方法、路径、角色和实现模块。[接口说明](../docs/接口说明.md) 给出请求参数、返回格式及状态码。

## 一笔订单怎样写入数据库

```mermaid
sequenceDiagram
  participant P as 发布者
  participant R as 跑腿员
  participant API as 业务服务
  participant DB as SQLite
  P->>API: POST /api/orders
  API->>DB: 校验分类与地址版本，保存订单、事件和通知
  DB-->>API: 唯一订单编号
  API-->>P: PENDING
  R->>API: POST /api/orders/{id}/accept
  API->>DB: BEGIN IMMEDIATE 后校验资格、归属、状态与轮次
  API->>DB: 按原状态和轮次更新，写事件和通知，提交
  API-->>R: ACCEPTED 或 409
  R->>API: 开始执行，上传本轮取件及交付凭证
  R->>API: 提交完成
  API->>DB: 核对本轮有效凭证，进入 WAIT_CONFIRM
  P->>API: 确认完成
  API->>DB: 同一事务写完成状态、账单、信用、事件和通知
  P->>API: 提交评价
  API->>DB: 校验订单归属及唯一评价，写评价和相应信用流水
```

### 接单并发

同一服务实例的写操作使用同步事务。事务先取得写锁，重新读取订单并校验当前登录者。条件更新同时匹配订单主键、原状态和接单轮次，只有影响一行才提交。抢同一笔订单的后续请求得到冲突响应。接单人放弃后再次接单会递增轮次，聊天、凭证和投诉均按轮次处理。

### 失败与追溯

重复发布由发布者和提交编号的组合唯一约束阻止。每个订单至多生成一笔账单、一条评价。普通发布者确认完成时才产生收入记录。管理员核实完成只改变订单及相关记录。撤销完成保留原账单并标记冲正。订单写入失败时相关数据库修改一起回滚。图片先独立上传，未关联文件超过保留时间后由维护任务清理。

### 权限和边界

客户端只提交业务字段，发布者和跑腿员由后端会话确定。管理员使用独立账号，材料查阅和管理操作记入审计表。统计和核验读取数据库，客户端不能提交 SQL。订单核验只输出编号、状态、轮次、数量和金额等核对字段。该实现适合单机演示。正式部署还需配置微信凭证、HTTPS 域名并完成真机和容量验证。

## 独立验收

运行 `node tests/persistence.mjs`。脚本在临时目录创建数据库，启动真实后端子进程并经 HTTP 完成一笔订单。待该进程退出后以只读连接核对状态变化、凭证、评价、账单和外键。再启动全新进程重新登录读取原订单。最后在临时事务内模拟一分钱偏差，确认核验能检出，再回滚。结束后清理临时目录。整个过程不写入当前演示库。
