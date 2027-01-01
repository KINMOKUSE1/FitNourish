# FitNourish 教练端宽屏验证 · Tasks

## 本机访问

在 `E:\FitNourish-shadcn` 使用 PowerShell 7.4+。本次演示已初始化。Docker Desktop 启动后可恢复本地服务。

```powershell
./scripts/start-shadcn.ps1
(Get-Content .local/demo.json -Raw | ConvertFrom-Json).accounts.coachA
```

- [英文基准](http://127.0.0.78:5178/preview/tasks.html)使用官网 100 条原始数据。与上游一样，Add Task 和示例菜单中的业务命令没有接入写操作。
- [学员名单](http://127.0.0.78:5178/preview/students.html)直接使用教练甲登录。教练乙可查看无学员状态。名单默认只列指导中的学员，头像菜单可进入原站的全部指导关系。点击姓名或行菜单前往现有业务页，浏览器返回可回到预览。
- 浏览器使用独立回环地址隔离同名 Cookie。Vite 只代理到 127.0.0.1:8078，PostgreSQL 容器为 `fn-shadcn-3957d78`，只发布到 127.0.0.1:55478。启动前请确保端口未被其他应用占用。恢复脚本不会关闭已有进程、迁移库或新建账号。
- 原始截图和三栏查看器存于本机 `.local/comparison-1798718729982/index.html`。三栏模式按示例外框对齐，逐张查看保留完整视口。账号、截图及数据库配置均不进入 Git。

## 视觉基准和源码

对照 [Docs](https://ui.shadcn.com/docs)、[Blocks](https://ui.shadcn.com/blocks) 与 [Tasks](https://ui.shadcn.com/examples/tasks)。Tasks 的每行对应一个可查找、筛选、进入详情的对象，且原有两列可以并列显示训练与营养资料。Dashboard 的概览图表和侧栏在这个名单验证中没有对应任务。

采用 [shadcn-ui/ui 00d00f6](https://github.com/shadcn-ui/ui/tree/00d00f6a6c64c5854dcfa5be1351d9f00c57383c/apps/v4/app/%28app%29/examples/tasks) 的桌面示例、[new-york-v4](https://github.com/shadcn-ui/ui/tree/00d00f6a6c64c5854dcfa5be1351d9f00c57383c/apps/v4/registry/new-york-v4/ui) 组件和 [globals.css](https://github.com/shadcn-ui/ui/blob/00d00f6a6c64c5854dcfa5be1351d9f00c57383c/apps/v4/app/globals.css) 的浅色 Neutral 变量。调整模块路径，将 Next 文件读取改为 Vite JSON 导入。保留原头像 03、MIT 许可和字体 OFL。只取示例外框以内的产品构图，不复制官网导航、宣传区、移动截图或主题切换器。

沿用 React 19.3.1、Tailwind 4.3.5、Zod 4.6.7。组件配套版本为 Radix UI 1.4.3、Lucide React 0.474.0、TanStack React Table 9.0.0、cmdk 1.1.1、cn 0.2.4、class-variance-authority 0.7.1、tw-animate-css 1.5.0。拉丁字母使用官网 [Geist](https://ui.shadcn.com/_next/static/immutable/media/605ce01b664af129-s.p.0zr6hhvz-h9nw.woff2) 和 [Geist Mono](https://ui.shadcn.com/_next/static/immutable/media/6f240fb509094cc8-s.p.32f10yu79vtgx.woff2) 的本地副本。中文补充 Noto Sans SC Variable 6.0.1，保留原字阶和行距。

两个 HTML 入口只导入预览样式，Tailwind 双向排除跨目录扫描，现有业务路由和生产构建入口不变。原业务页的绿色主题、通用按钮和表单选择器不进入示例文档。英文和中文共用表格、分页、筛选、菜单与界面组件。

## 业务与权限

`GET /api/v1/me` 校验角色，按 `nextCursor` 读完 `/relationships`，排除已结束关系，再通过 `/students/{studentId}/profile?relationshipId=…` 读取姓名、训练经验、主要目标和两项 `readiness`。资料齐全仅表示对应必填项完整。缺项可悬停查看，姓名和目标缺失时如实提示。筛选和勾选只在浏览器内生效，无批量写入。邀请、档案、计划、进度和私人备注沿用原有路由。未改后端、模型、业务规则或权限。

演示使用独立新库。现有种子提供一名有双计划历史的学员，另外 27 个虚构账号依次通过注册、邀请、接受、更新档案和教练回读建立。其余学员不假设已交付计划。没有名单聚合接口，28 人需要 2 次关系分页和 28 次档案读取，每组最多 6 个并发。当前适用于视觉验证，未做大名单负载验证。请求失败时隐藏名单并提供重试，不用占位学员替代。

## 浏览器复核

Windows Chrome 159.0.8154.113，浅色，缩放 100%，DPR 1。每组检查正常、行悬停、输入框聚焦、行菜单、筛选菜单、空结果和选中。每页 25 行，行高 49px。三个版本在下列视口均无整页横向溢出。

| 视口 | 外框宽 | 表格宽 | 英文相对官网最大列起点偏差 | 中文相对官网最大列起点偏差 |
| --- | ---: | ---: | ---: | ---: |
| 1440 × 900 | 1336 | 1268 | 0 | 0.3125px |
| 1366 × 768 | 1286 | 1218 | 0 | 0.34375px |
| 1920 × 1080 | 1472 | 1404 | 0 | 0.375px |

以上来自正常状态首行六个单元格的 DOM 坐标。官网保留固定导航，滚动后外框顶部约 79.8px，本地独立入口为 24px。按外框对齐后，受小数坐标和边框取整影响，部分表格线与文字基线有 1px 差异。中文按实际内容适配徽标和列宽，文本长度及留白不同。空结果使用「共 0 页」。仅验证桌面浅色。

```powershell
node e2e/verify-roster.mjs
node e2e/capture-shadcn.mjs
```

第一条使用初始演示名单验证角色、分页、复合筛选、重置、勾选、列显隐、排序与五个原站入口。第二条需访问官网，在独立浏览器上下文捕获三个版本，写入新的 `.local/comparison-时间戳`，打印查看器路径。官网后续改版可能改变对照结果。前端 lint、类型检查和构建通过。首次完整 Vitest 运行中测量页一项超时，单独复测及原配置整套复跑通过，共 81 项。

## 全新环境首次建立

本机已有实例可跳过本节。以下仅用于全新检出、未占用的专用端口和容器名。需要 Node、pnpm、uv、Python 3.12、Docker Desktop 与 Chrome。

```powershell
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
if (Test-Path .local/database.env) { throw '已有演示配置，请使用恢复脚本' }
pnpm --dir frontend install --frozen-lockfile
pnpm --dir e2e install --frozen-lockfile
uv sync --directory backend --frozen
New-Item -ItemType Directory -Path .local -Force | Out-Null
$pw = [Guid]::NewGuid().ToString('N')
"POSTGRES_PASSWORD=$pw" | Set-Content .local/database.env -Encoding ascii
docker run -d --name fn-shadcn-3957d78 --env-file .local/database.env -p 127.0.0.1:55478:5432 postgres:17-alpine
$env:DATABASE_URL = "postgresql+psycopg://postgres:$pw@127.0.0.1:55478/postgres"
$env:PRIVATE_FILES_DIR = "$PWD\.local\private"
$env:TRUSTED_ORIGINS = '["http://127.0.0.78:5178"]'
Start-Sleep 5
uv run --directory backend --frozen alembic upgrade head
uv run --directory backend --frozen python -m app.demo_seed --output ../.local/demo.json
./scripts/start-shadcn.ps1
node e2e/seed-roster.mjs
```

演示初始化只运行一次。不要把已有库指向初始化命令。


## 模拟账号固定业务日期

运行 `python scripts/pin-demo-date.py`，从现有 `.local/demo.json` 与
`.local/review-population.json` 收集模拟账号 UUID，写入本地
`.local/demo-clock.json`，固定为 **2026-12-31**。不修改已有训练、饮食或照片。
前后端按认证账号同步该日期：默认日期、统计窗口、计划状态和目标倒计时
保持一致。未列入文件的账号仍使用北京时间真实日期。
登录会话、预览有效期及记录创建时间仍使用真实时间。
不提供网页端改时钟入口，也不按邮箱前缀推断模拟身份。
新增模拟账号后重新运行此脚本即可更新名单；普通业务数据无需每日续写。
代码首次启用需要重启 API，之后修改本地日期配置不需要重启。
本次按用户要求未运行测试、构建或自动化检查。


## 本地模型配置

专用预览启动脚本从 Git 忽略的 `.local/deepseek.env` 读取
`DEEPSEEK_API_KEY`，只传入本地 API 进程，不写入前端或版本库。
更新配置后重启 API；在 AI 起草中重新预览资料，即可读取当前模型可用状态。
本次仅配置并重启，没有请求模型生成，密钥有效性与模型返回等待实际使用确认。
