# 青禾校园跑腿平台 · Spring Boot 版

微信原生小程序和 Web 管理端共用 Java Spring Boot 后端与 MySQL 8.0。源码入口为 [backend](backend/README.md)，数据库与初始化 SQL 见 [Navicat 操作指南](database/mysql/README.md)。

**本机演示双击 [demo.cmd](demo.cmd)。** [配置接口](http://127.0.0.1:8787/api/config) 中应同时看到 `"backend":"spring-boot"`、`"database":"mysql"` 和 `"demo":true`。服务已经运行时直接访问 [浏览器预览](http://127.0.0.1:8787/)、[管理后台](http://127.0.0.1:8787/admin/) 或 [Swagger UI](http://127.0.0.1:8787/swagger-ui.html)。

已有 MySQL 数据库无需重新建表或导入。本地连接信息保存在根目录 `.env.mysql`。全新安装请先看 [配置和启动说明](backend/README.md)。业务服务只运行 Spring Boot，Node.js 仅用于测试和文档生成。

## 在微信开发者工具中打开

1. 选择“小程序 → 导入”，目录选包含 `app.json` 和 `project.config.json` 的整个 `express` 文件夹。使用压缩包时先解压，选解压后包含这两个文件的目录。
2. 选择“普通编译”，点击“编译”。启动页为 `pages/home/home`。首页使用本地图片和标明“示例”的访客任务，不依赖网络。底栏为微信原生的首页、订单大厅、发布、消息、我的。我的订单可从首页或我的进入。
3. 要操作订单，请在电脑上启动下方演示服务，点击首页右上角“登录”，选择一个演示账号。登录后示例替换为接口返回的真实业务数据。

仓库的 project.config.json 使用 touristappid 占位，导入时请核对本机配置的 AppID。若旧项目一直提示找不到 app.json，检查导入目录是否正确，关闭该项目后重新导入根目录。若首页能打开但无法登录，检查本机服务和开发者工具“详情 → 本地设置”中的域名校验选项。本机演示使用 HTTP 回环地址，调试配置关闭域名校验。正式发布请恢复校验。

[微信模拟器五栏首页](docs/screenshots/wechat-home-v13.png) · [管理台系统设置](docs/screenshots/settings.png)

## 启动演示服务

使用 JDK 17 至 25、Maven 3.9 和 MySQL 8.0。当前在 JDK 25 上验证。首次运行自动构建，重复双击会检查并复用已启动的演示服务。修改 Java 或浏览器预览资源后，先停止演示服务，再执行 `.\scripts\campus.cmd build` 并重启。

1. 在微信模拟器中登录林小满，另开[浏览器用户端](http://127.0.0.1:8787/)登录陈一舟。也可用两个浏览器标签页，分别点击首页“登录”后选择不同账号。
2. 打开 [管理后台](http://127.0.0.1:8787/admin/)，账号为 `admin`。首次启动随机生成的本机密码保存在 `data/demo-admin.txt`，改密后以新密码为准。为减少密码暴露，服务启动时只显示初始密码文件位置。
3. 自己启动的终端可按 Ctrl+C 停止。后台运行时先用 `Get-NetTCPConnection -LocalPort 8787 -State Listen` 核实 PID，再核对进程命令行中是否包含 `backend/target/campus.jar`，避免影响其他 Java 应用。

演示模式仅监听本机。前三个演示身份已通过跑腿员认证。周新雨首次登录后创建，可用于演示身份申请、审核和申诉。在空库执行 04 演示脚本会生成 3 个虚构用户和 15 笔样例订单，其中 6 笔待接单、6 笔已完成、3 笔已取消。历史订单包含聊天、图标示意凭证、评价和收入。新订单需要自己上传 JPG 或 PNG。所有图表读取实际数据库。再次启动保留已有操作。请只使用模拟数据。

如需在启动后端前查看数据，可在本机空白演示库中按 [Navicat 操作指南](database/mysql/README.md) 运行 [04-demo-data.sql](database/mysql/04-demo-data.sql)。已初始化的库无需再导入。管理员和公告在演示服务首次启动时创建。

## 微信身份和正式环境

1. 另建正式库 `qinghe_campus` 并执行 [建表 SQL](database/mysql/01-schema.sql)。在 `.env.mysql` 中设置正式库连接信息、至少 10 位的独立初始密码 `ADMIN_PASSWORD`，以及配套的 `WX_APP_ID` 和 `WX_APP_SECRET`。密码只用于首次创建管理员，后续修改环境变量不会重置数据库中的密码。
2. 核对 `project.config.json` 的 `appid`，把 `utils/config.js` 的 `baseURL` 改为可由手机访问的 HTTPS 服务地址，保留尾部 `/api`。在小程序后台配置对应的 request 和 socket 合法域名，将项目及私有配置中的 `urlCheck` 设为 true。密钥只留在服务端。手机上的 127.0.0.1 指向手机自身。
3. 在服务端运行 `java -jar backend/target/campus.jar`。默认绑定本机 8787，部署时可由 HTTPS 反向代理转发，请允许至少 5 MB 的请求体。若与本机演示同时运行，另设 `PORT` 并同步调整访问地址。后台使用同一服务的 `/admin/`。
4. 正式库 `qinghe_campus` 与演示库 `qinghe_demo` 独立。正式模式关闭模拟登录和浏览器小程序预览，无预置业务数据。首次微信登录后到“我的 → 编辑”补充手机号和校区，即可发单。接单前需要提交校园证明并通过后台审核。

微信开发者工具模拟器已验证五栏首页显示。真实微信授权、公网环境与手机验收仍需按[实机检查表](docs/演示与验收.md)执行。浏览器预览仅用于本地演示。

## 验证

[本次 Spring Boot 联调记录](docs/SpringBoot联调记录.md) 包含原库核对、页面请求与测试范围。验收单独构建到 `backend/target/acceptance/`，可在演示服务运行时执行。

```powershell
npm.cmd test
npm.cmd run db:check
.\scripts\check-mini.ps1 -DevTools 'E:\WeChat\微信web开发者工具'
```

- `npm.cmd test` 在临时 MySQL 中运行 Java 测试、43 项接口验收、并发首次登录、WebSocket、信用与申诉、备份恢复、前端及浏览器流程。测试工具需要 Node.js 24、mysqld、Chrome 或 Edge。验收会核对 Spring OpenAPI、数据库字段及离线接口字典。
- `npm.cmd run test:browser` 使用无界面 Chrome 或 Edge 和临时配置运行演示用户及后台流程，截图保存在 `.qa`。未自动找到浏览器时通过 `CHROME_PATH` 指定可执行文件。测试自己启动独立临时服务，不使用当前业务库。
- 小程序检查脚本使用本机微信开发者工具中的 `wcc.exe` 和 `wcsc.exe`。安装路径不同时替换上述目录。该脚本检查页面脚本、JSON、模板和样式，不能替代真机测试。

## 备份和恢复

在根目录执行 `npm.cmd run backup` 备份 MySQL 演示库，或使用管理后台“系统设置 → 生成完整备份”。备份文件为 `backups/*.sql`，包含业务数据和图片，不含登录会话。请在新建空库中恢复并核对订单。

恢复前先在 Navicat 创建空白库，在新库中导入备份，然后执行 [核验 SQL](database/mysql/02-order-check.sql)。备份包含图片和账户资料，仅限本机保管。

也可在已安装验收工具的环境运行 `node tests/mysql.mjs --verify-backup=backups/实际文件名.sql`，对自己生成的可信备份做独立实例恢复核验。

## 项目导航

|路径|用途|
|---|---|
|`app.json`、`pages/`、`icons/`、`utils/`|微信小程序入口、17 个页面、本地图片及公共请求和导航逻辑|
|`backend/src/main/java/com/qinghe/campus/`|Spring Boot 启动、鉴权、订单、推荐、统计与备份|
|`backend/src/test/`|Java 推荐评分、摘要及金额单元测试|
|`database/mysql/01-schema.sql`|MySQL 建表、外键、索引和唯一约束|
|`admin/`、`preview/`|管理后台及仅本机启用的浏览器预览|
|`tests/`、`scripts/`|自动化验收、备份恢复、小程序静态检查|

[总体设计与数据关系](docs/系统设计.md) · [接口使用说明](docs/接口说明.md) · [答辩演示和验收](docs/演示与验收.md)

![浏览器预览首页](docs/screenshots/home.png)

![运营概览](docs/screenshots/admin.png)
