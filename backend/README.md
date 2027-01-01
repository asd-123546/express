# 青禾校园跑腿 Java 后端

项目采用 Java、Spring Boot 3.5.16、Spring Security、MyBatis Spring Boot Starter 3.0.4、Spring JDBC、HikariCP 和 MySQL 8。源代码按 Java 17 编译，开发与验收环境采用 JDK 25 和 Maven 3.9.7。运行服务无需启动 Node.js。

## 本机使用

已有业务库时保留原库，不重复导入 SQL。首次搭建请按 [Navicat 指南](../database/mysql/README.md) 在空库执行 00 和 01 脚本。若需要 15 笔演示订单，在首次启动前完整执行 04。复制根目录的 `.env.mysql.example` 为 `.env.mysql` 并填写专用账号。应用只需演示库上的 SELECT、INSERT、UPDATE、DELETE 权限。

在项目根目录执行以下 Windows 命令。

| 任务 | 命令 |
|---|---|
| 首次编译或修改 Java、管理端和预览资源后重新打包 | `.\scripts\campus.cmd build` |
| 启动本机演示 | `.\demo.cmd` |
| 只读核对 MySQL 订单 | `.\scripts\campus.cmd check` |
| 导出 MySQL 快照 | `.\scripts\campus.cmd backup` |
| 运行整套自动化测试 | `.\scripts\campus.cmd test` |
| 使用独立正式库和微信登录配置 | `.\scripts\campus.cmd start` |

脚本优先使用 `CAMPUS_JAVA_HOME`，其次查找用户目录下的 JDK 25，最后沿用 `JAVA_HOME`。设置仅作用于本次命令。若使用 Maven 和 Java 命令，在仓库根目录运行 `mvn -f backend/pom.xml package`，之后运行 `java -jar backend/target/campus.jar --demo`。去掉 `--demo` 可选择正式模式。加上 `--check` 或 `--backup` 可执行独立的核验或导出任务，它们不会启动 HTTP 服务或写入样例数据。

## IDEA 调试

1. 在 IDEA 打开 `backend` 目录，作为 Maven 工程加载 [pom.xml](pom.xml)，使用 JDK 25。保留父目录中的 `.env.mysql`、数据库脚本和前端资源。
2. 在右上角选择 [青禾后端 MySQL](.run/Qinghe.run.xml)，点击绿色运行按钮。配置已指定启动类 [CampusApplication](src/main/java/com/qinghe/campus/CampusApplication.java) 和参数 `--demo --server.port=8787`，自动读取父目录的 `.env.mysql`，默认连接 `qinghe_demo`。IDEA 自动生成的同名主类配置可能没有 `--demo`，会进入正式模式。日常启动只用“青禾后端 MySQL”，无需再双击 `demo.cmd`。要释放 8787 端口，点击该运行项的红色停止按钮。
3. 打开 [配置接口](http://127.0.0.1:8787/api/config)，检查 `backend=spring-boot`、`database=mysql`、`demo=true`。浏览器提供 [管理端](http://127.0.0.1:8787/admin/)、[演示端](http://127.0.0.1:8787/) 和 [Swagger UI](http://127.0.0.1:8787/swagger-ui.html)。演示管理员为 admin，初始密码保存在本机 `data/demo-admin.txt`，已有管理员不会重置。
4. 微信开发者工具导入包含 app.json 的仓库根目录，普通编译后重新登录。浏览器预览读取构建时打包的小程序资源，微信开发者工具直接读取源码。

## 正式部署

在根目录运行 `npm run build:release` 或在 backend 运行 `mvn -Prelease clean package`。正式 JAR 位于 `target/release/campus.jar`，不含预览资源和演示 SQL。首次部署请准备独立的正式库、服务端微信凭据和初始管理员密码。参见[部署与上线检查](../docs/微信小程序部署与上线检查.md)和 [Nginx 模板](deploy/nginx.conf.example)。

## 业务结构

| 模块 | 职责 |
|---|---|
| WebConfig、AuthController、Bootstrap | 身份、角色、会话、登录限流和首次启动检查 |
| OrderController、OrderService、CampusMapper | 订单状态机、接单事务、消息、凭证、投诉与评价 |
| ProfileController、ImageService、ChatSocket | 用户资料、通知、地址、收入、私有图片和 WebSocket |
| Recommendation、PolicyService | 规则评分、认证资格、信用流水及超时提醒 |
| AdminController、PlatformController | 管理操作、公告、审核、申诉、系统设置与审计 |
| ReportsController、BackupController、DatabaseTool | 图表、核验、导出及备份 |
| Db、Values | 参数绑定、分页、输入校验和统一响应 |

MyBatis 执行接单条件更新、行锁和身份查询，Spring JDBC 处理动态筛选和统计。两者共用一个事务管理器和数据源。MyBatis 缓存范围为单条语句，使同一事务内连续计分可以读到前一次写入的余额。接单成功后在事务内写入时间线与通知。发布者确认后生成一笔账单，管理员撤销时冲回相关信用并将原账单标记为已冲正。

## 数据与验收

- 现有 MySQL 表名、字段、主键、时间戳与金额单位保持兼容。启动不执行建库、删表、清库或样例订单覆盖。演示模式只在缺少时补齐演示账号、分类与初始管理员。旧版管理员 scrypt 密码仍可校验，首次设置或改密使用 PBKDF2。
- 测试使用 Node.js 24、mysql2、可执行的 mysqld 和 Chrome 或 Edge。测试程序使用临时数据目录、随机端口和临时用户，实际业务库不参与测试。可通过 `MYSQLD_PATH`、`CHROME_PATH` 指定可执行文件。小程序编译另见 [根目录说明](../README.md)。
- 演示端仅支持本机，正式环境需配置独立数据库账号、微信凭据、域名及 HTTPS/WSS。WebSocket 握手使用与 HTTP 相同的 Bearer 令牌，消息正文仍从订单接口按当前轮次读取。
