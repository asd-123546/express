# 青禾校园跑腿平台 V1.3

express 仓库用于校园跑腿和社区团购。当前版本实现校园跑腿业务，包含微信小程序、Node.js 后端和管理后台。

## 使用 MySQL 与 Navicat

建议按 [MySQL 接入指南](database/mysql/README.md) 在 Navicat 执行 [建库 SQL](database/mysql/00-create-demo.sql) 和 [建表 SQL](database/mysql/01-schema.sql)。复制 [.env.mysql.example](.env.mysql.example) 为 `.env.mysql` 并填写本机连接信息，然后双击 [mysql-demo.cmd](mysql-demo.cmd)。原有的 demo.cmd 和下文 SQLite 备份、恢复步骤适用于旧版兼容模式。

打开 [MySQL 表关系、字段和接口](database/mysql/MySQL数据库设计.html) 浏览设计。通过 [配置接口](http://127.0.0.1:8787/api/config) 确认返回 `"database":"mysql"`，再在小程序中发单。Navicat 可执行 [核对查询](database/mysql/03-check.sql)。首次启动 MySQL 使用独立演示数据，不会导入已有 SQLite 数据。

## 后端和数据库入口

后端从 [server/main.mjs](server/main.mjs) 启动，数据库按 [server/schema.sql](server/schema.sql) 建表。打开 [后端设计](server/README.md)、[数据库设计与接口目录](database/数据库设计.html) 或 [数据库运行说明](database/README.md) 查看实现。HTML 下载到本地后可离线查询表、字段、外键、索引和接口。

双击根目录的 **后端与数据库验收.cmd** 可在临时库验证完整订单，退出进程后独立查库，并在新进程读取原订单。已有演示库只做只读检查。日常使用双击 **demo.cmd** 启动，管理员可进入 [数据库核验](http://127.0.0.1:8787/admin/#reconciliation) 按订单编号核对记录。

[升级说明、七项缺陷复核与答辩步骤](docs/升级与回归.md)

本项目按 V1.2 需求实现原生微信小程序、HTTP 服务、SQLite 数据库和 Web 管理后台。附带一个复用小程序 WXML、WXSS 与页面脚本的本机浏览器预览，方便在一台电脑上扮演多个角色。

## 在微信开发者工具中打开

1. 选择“小程序 → 导入”，目录选包含 `app.json` 和 `project.config.json` 的整个 `express` 文件夹。使用压缩包时先解压，选解压后包含这两个文件的目录。
2. 选择“普通编译”，点击“编译”。启动页为 `pages/home/home`。首页使用本地图片和标明“示例”的访客任务，不依赖网络。底栏为微信原生的首页、订单大厅、发布、消息、我的。我的订单可从首页或我的进入。
3. 要操作订单，请在电脑上启动下方演示服务，点击首页右上角“登录”，选择一个演示账号。登录后示例替换为接口返回的真实业务数据。

仓库和分发压缩包使用 `touristappid` 占位，导入时可使用自己的测试 AppID。若旧项目一直提示找不到 app.json，检查导入目录是否正确，关闭该项目后重新导入根目录。若首页能打开但无法登录，检查本机服务和开发者工具“详情 → 本地设置”中的域名校验选项。本机演示使用 HTTP 回环地址，调试配置关闭域名校验。正式发布请恢复校验。

[微信模拟器五栏首页](docs/screenshots/wechat-home-v13.png) · [管理台系统设置](docs/screenshots/settings.png)

## 启动演示服务

使用 Node.js 24，在项目目录双击 `demo.cmd` 或执行下方命令。运行和接口测试都无需安装 npm 包，不用另外配置数据库。

```powershell
node server/main.mjs --demo
```

1. 在微信模拟器中登录林小满，另开[浏览器用户端](http://127.0.0.1:8787/)登录陈一舟。也可用两个浏览器标签页，分别点击首页“登录”后选择不同账号。
2. 打开 [管理后台](http://127.0.0.1:8787/admin/)，账号为 `admin`。首次启动随机生成的本机密码保存在 `data/demo-admin.txt`，改密后以新密码为准。为减少密码暴露，服务启动时只显示初始密码文件位置。
3. 服务已在运行时直接登录。自己启动的终端可按 Ctrl+C 停止。后台方式运行时，可用 `Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Select-Object ProcessId,CommandLine` 核对带有 `server/main.mjs --demo` 的进程，再按对应 PID 停止。避免结束其他项目的 Node 进程。

演示模式仅监听本机。前三个演示身份已通过跑腿员认证。周新雨首次登录后创建，可用于演示身份申请、审核和申诉。首次初始化会生成 3 个虚构用户、15 笔不同时间与状态的样例订单、对应的履约记录及公告。历史样例使用占位凭证图片，新订单需要自己上传 JPG 或 PNG。所有图表读取实际数据库。再次启动保留已有操作。请只使用模拟数据。

## 微信身份和正式环境

1. 在项目根目录复制 `.env.example` 为 `.env`。设置 `ADMIN_PASSWORD` 为至少 10 位的独立初始密码，并填写配套的 `WX_APP_ID` 和 `WX_APP_SECRET`。密码只用于首次创建管理员，后续修改环境变量不会重置数据库中的密码。
2. 核对 `project.config.json` 的 `appid`，把 `utils/config.js` 的 `baseURL` 改为可由手机访问的 HTTPS 服务地址，保留尾部 `/api`。在小程序后台配置对应的 request 合法域名，将项目及私有配置中的 `urlCheck` 设为 true。密钥只留在服务端。手机上的 127.0.0.1 指向手机自身。
3. 在服务端运行 `node server/main.mjs`。默认绑定本机 8787，部署时可由 HTTPS 反向代理转发，请允许至少 5 MB 的请求体。若与本机演示同时运行，另设 `PORT` 并同步调整访问地址。后台使用同一服务的 `/admin/`。
4. 正式库 `data/campus.sqlite` 与演示库 `data/demo.sqlite` 独立。正式模式关闭模拟登录和浏览器小程序预览，无预置业务数据。首次微信登录后到“我的 → 编辑”补充手机号和校区，即可发单。接单前需要提交校园证明并通过后台审核。

微信开发者工具模拟器已验证五栏首页显示。真实微信授权、公网环境与手机验收仍需按[实机检查表](docs/演示与验收.md)执行。浏览器预览仅用于本地演示。

## 验证

```powershell
npm.cmd test
npm.cmd run test:browser
.\scripts\check-mini.ps1 -DevTools 'E:\WeChat\微信web开发者工具'
```

- `npm.cmd test` 执行 43 项需求对应的后端自动化检查，更新[测试记录](docs/测试记录.md)，并附加检查模拟微信凭证交换、登录失败限制、数据库备份和重启。新增的 tests/regression.mjs 与 tests/pages.mjs 检查换人、过期、信用申诉、图片备份和前端请求乱序。也可单独执行 `node tests/acceptance.mjs` 与 `node tests/integration.mjs`。
- `npm.cmd run test:browser` 使用无界面 Chrome 或 Edge 和临时配置运行演示用户及后台流程，截图保存在 `.qa`。未自动找到浏览器时通过 `CHROME_PATH` 指定可执行文件。测试自己启动独立临时服务，不使用当前业务库。
- 小程序检查脚本使用本机微信开发者工具中的 `wcc.exe` 和 `wcsc.exe`。安装路径不同时替换上述目录。该脚本检查页面脚本、JSON、模板和样式，不能替代真机测试。

## 备份和恢复

系统设置 → 生成完整备份可在后台执行同样操作。在根目录执行 `node scripts/backup.mjs --demo` 备份演示库，正式库使用 `node scripts/backup.mjs`。脚本通过 SQLite 在线备份接口生成 `backups` 目录下的单文件副本并执行完整性校验。建议答辩前备份一次。演示管理员密码文件请另行妥善保存。

恢复时先停服，将原数据库、同名 `-wal`、`-shm` 文件及 `.sqlite.images` 目录一起移往安全位置。新备份已内嵌图片，启动后自动重新分离。运行 `node scripts/restore.mjs demo-实际时间戳.sqlite`，传入 `backups` 内的实际文件名。脚本按文件名前缀恢复，拒绝覆盖现有库，恢复后清理旧会话。打开服务重新登录。正式库同理。不要公开数据库、图片备份、密码文件或 `.env`。

## 项目导航

|路径|用途|
|---|---|
|`app.json`、`pages/`、`icons/`、`utils/`|微信小程序入口、17 个页面、本地图片及公共请求和导航逻辑|
|`server/app.mjs`|HTTP 入口、路由、登录态、事务与统一响应|
|`server/orders.mjs`、`recommend.mjs`|订单状态机、履约、沟通、评价、投诉和推荐评分|
|`server/users.mjs`、`admin.mjs`、`stats.mjs`|用户服务、后台管理、权限控制和统计|
|`server/platform.mjs`、`policy.mjs`、`storage.mjs`|身份审核、信用、超时策略、私有图片、导出和备份|
|`server/schema.sql`|建表、外键、索引和唯一约束|
|`admin/`、`preview/`|管理后台及仅本机启用的浏览器预览|
|`tests/`、`scripts/`|自动化验收、备份恢复、小程序静态检查|

[总体设计与数据关系](docs/系统设计.md) · [接口使用说明](docs/接口说明.md) · [答辩演示和验收](docs/演示与验收.md)

![浏览器预览首页](docs/screenshots/home.png)

![运营概览](docs/screenshots/admin.png)
