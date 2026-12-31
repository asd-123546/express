# 校园跑腿数据库设计与运行

MySQL 8.0 方案请从 [Navicat 操作指南](mysql/README.md) 和 [MySQL 数据字典](mysql/MySQL数据库设计.html) 开始。以下内容介绍保留的 SQLite 兼容方案。

## 文件位置和用途

|内容|位置|
|---|---|
|完整物理模型、字段、约束、索引、接口目录|[数据库设计.html](数据库设计.html)，双击后可离线浏览|
|实际执行的 SQLite 建表脚本|[server/schema.sql](../server/schema.sql)|
|初始化、旧库兼容和事务|[server/core.mjs](../server/core.mjs)|
|初始管理员、分类和演示数据|[server/seed.mjs](../server/seed.mjs)|
|跨表核验|[order-check.sql](order-check.sql)、[后端查询服务](../server/reconciliation.mjs)|
|演示库|项目根目录下 data/demo.sqlite|
|正式库|正式服务首次启动后生成 data/campus.sqlite|
|受控图片|对应库旁的 .sqlite.images 目录|
|备份|backups 目录，备份文件内含关联图片|

## 从空目录运行

源码压缩包不分发本机业务数据、会话和管理员密码。解压后双击根目录的 demo.cmd，首次启动会创建演示库、初始账号和样例。直接执行 schema.sql 可以建立空表，运行服务时才会完成账号和分类初始化。请使用 SQLite 工具读取数据库文件。微信开发者工具的源码编辑器无法按文本解析该文件。

## 怎样复核

1. 在根目录执行 `node database/inspect.mjs`，只读检查演示库的完整性、外键与订单。正式库使用 `node database/inspect.mjs --campus`。找不到文件时会明确提示，不会创建新库。
2. 登录 [数据库核验](http://127.0.0.1:8787/admin/#reconciliation)。通过小程序发布订单，复制完整编号查询。接单、交付、确认和评价后刷新即可看见同一行的变化。命令行也可执行 `node database/inspect.mjs --no=实际完整编号`。
3. 在根目录执行 `node tests/persistence.mjs` 或双击 **后端与数据库验收.cmd**，执行两次独立进程验证。测试订单仅保存在隔离的临时数据库。
4. 执行 `node database/design.mjs` 可依据实际建表语句和路由重新生成离线设计文件，无需打开运行库。

## 约束和口径

订单保存分类和地址快照。停用分类、修改或删除常用地址不会重写历史订单。orders.extra 存放按场景校验的 JSON。快递保存公司和取件码，代买保存清单、数量、预算和替代规则，代送保存物品、数量与交接说明。

订单的最新状态变更事件应与订单主表一致。核验只计算本轮未移除的凭证。快递需要取件和交付两类证明，其他类型需要交付证明。发布者确认后应有且只有一笔有效账单，未约定金额用 NULL，零元用整数 0，所有金额以分保存。管理员核实完成可以没有账单。冲正保留原始信息和理由。

核验按规则顺序显示每单首个异常，不自动修改记录。外键完整性、凭证图片能否读取、业务状态和金额一致性分别验证。用户和管理员会话共用 sessions 表，由 role 与 account 解析身份。事件的 actor 结合 role 解释，系统事件使用编号 0。这两处多态关联由服务层校验。

## 数据保护

运行时使用 WAL。请用 `node scripts/backup.mjs --demo` 生成可恢复副本，避免只复制运行中的主文件。恢复前停服并另存原数据库、同名 WAL 和 SHM 文件与图片目录。恢复脚本拒绝覆盖现有数据库。详见[备份和恢复](../README.md#备份和恢复)。
