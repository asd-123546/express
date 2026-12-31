# MySQL 数据库与接口字典

[Navicat 配置与初始化](mysql/README.md) · [数据字典和控制器目录](mysql/MySQL数据库设计.html) · [建表脚本](mysql/01-schema.sql) · [订单核验](mysql/02-order-check.sql)

已有业务数据时无需重新导入。新建空白演示库时依次执行 00、01，按需在首次启动之前执行 04。03 可查看表、外键和样例订单。生产库不要运行演示数据脚本。

## 维护数据字典

修改 MySQL 建表脚本或 Spring 控制器后，在项目根目录执行 `npm.cmd run db:design`。生成器读取 SQL 的字段、约束、索引和注释，并从控制器映射生成 HTTP 接口列表。验收时会与 Spring OpenAPI 自动比对。WebSocket 单独见[接口说明](../docs/接口说明.md)。
