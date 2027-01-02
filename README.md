# FitNourish

FitNourish 是面向独立健身教练和学员的训练与营养协作系统。教练在电脑上安排训练和饮食，学员在手机上逐组、逐餐记录实际完成情况。双方可以在具体记录下交流，教练根据阶段进度调整下一周期的计划。

[运行演示](#运行演示) · [本地开发](#本地开发) · [测试与验证](#测试与验证) · [项目报告（PDF）](docs/delivery/第八组-FitNourish-项目考核存档资料.pdf) · [交付材料](docs/delivery/README.md)

![教练工作台，汇总学员近期训练、营养记录和待跟进事项](docs/delivery/assets/coach-dashboard.png)

| 学员今日安排 | 逐组训练记录 | 饮食日志 |
| --- | --- | --- |
| ![学员查看当天的训练场次和饮食任务](docs/delivery/assets/student-today.png) | ![三组卧推完成两组，保留第三组计划目标](docs/delivery/assets/student-workout.png) | ![早餐和午餐计入当日摄入量，晚餐尚未记录](docs/delivery/assets/student-nutrition.png) |

截图使用含 28 名虚构学员的[演示数据](docs/student-demo-data.md)。首次运行可用仓库自带的五账号场景体验完整流程。

## 主要功能

| 业务 | 使用方式 |
| --- | --- |
| 学员与指导关系 | 教练发出邀请，学员确认后分步填写档案。更换教练时保留个人实绩，原计划、私聊和照片按各自权限管理。 |
| 计划编排 | 教练从私人模板复制训练，按日、按餐安排营养。交付前预览变更范围，后续调整保留历史计划和已执行记录。 |
| 训练与饮食 | 学员可以逐组保存、刷新续练或部分结束训练。饮食按实际克数计算，更正份量后重新汇总。 |
| 反馈与进度 | 私聊和记录评论分别统计未读。双方可查看训练、饮食及体测趋势，学员可按日期比较照片并逐张授权。 |
| AI 辅助 | 支持训练与营养起草、近 7 日或 30 日复盘。教练可核对统计依据，将建议转为私人草稿，编辑后确认交付。 |
| 管理后台 | 管理员维护账号状态、重置临时凭据，并管理公共动作和食物的版本及启停状态。 |

## 运行演示

首次运行需要已启动的 Docker（Linux 容器模式）和 Docker Compose。以下命令使用 PowerShell 7，在仓库根目录执行。在 AI 生成设置中选择“演示样例”即可体验起草和复盘，无需模型密钥。

### 1. 配置并启动服务

```powershell
if (-not (Test-Path .env.demo)) { Copy-Item infra/.env.example .env.demo }
```

首次配置时，将 `.env.demo` 中的 `POSTGRES_PASSWORD` 改为本机专用的长随机密码，避免使用 URL 保留字符。已有数据库请沿用原密码。

```powershell
docker compose --env-file .env.demo up -d --build --wait
docker compose --env-file .env.demo ps
```

数据库、API 和 Web 服务就绪后，打开 [https://localhost:8443/login](https://localhost:8443/login)。Caddy 使用本地证书，端口可通过 `DEMO_HTTPS_PORT` 修改。证书验证、PWA 安装和备份恢复见[容器演示指南](docs/demo.md)。

### 2. 创建演示账号

初始化会创建一组独立的虚构账号、计划、执行记录及进度照片。以下命令将登录资料保存到本机的 `.local/compose-demo.json`，请妥善保管。后续启动同一套数据库时可直接使用已有账号。

```powershell
$accountFile = '.local/compose-demo.json'
if (-not (Test-Path $accountFile)) {
    New-Item -ItemType Directory -Path .local -Force | Out-Null
    docker compose --env-file .env.demo exec -T api python -m app.demo_seed --output /tmp/compose-demo.json
    if ($LASTEXITCODE -ne 0) { throw '演示数据初始化失败，请检查上方输出。' }
    $data = docker compose --env-file .env.demo exec -T api cat /tmp/compose-demo.json
    if ($LASTEXITCODE -ne 0) { throw '读取容器内的账号文件失败。' }
    $data | Set-Content -LiteralPath $accountFile -Encoding utf8
}
```

### 3. 验证教练与学员协作

从账号文件的 `accounts` 字段读取各自的 `email` 和 `password`，用两个独立浏览器会话分别登录。

1. 用 `coachA` 打开学员的进度页。初始化当天，过去三次计划中两次完整完成，训练完成率为 **66.7%**。
2. 用 `student` 打开部分完成的训练记录，核对两组实际数据及 **760 kg** 的训练容量，在该记录下发送反馈。
3. 回到教练会话，从消息中心打开反馈并回复。进入阶段复盘，选择“演示样例”，从建议创建下一周期的训练草稿。

`coachB` 可用于测试更换教练，`outsider` 用于检查非关联学员的访问限制，`admin` 用于维护账号和公共资源。

已有固定日期演示库的 Windows 环境可使用 `pwsh -File scripts/start-shadcn.ps1` 恢复服务，登录地址为 `http://127.0.0.78:5178/login`。该脚本依赖预置的专用数据库和本机配置，详见[运行与数据交接](docs/delivery/operations.md)。

## 技术架构

| 目录 | 技术与职责 |
| --- | --- |
| [frontend](frontend/) | React 19、TypeScript、Vite、Tailwind CSS 4 和 shadcn/ui。TanStack Query 管理服务端数据，ECharts 展示趋势。 |
| [backend/app](backend/app/) | Python 3.12、FastAPI 模块化单体。SQLAlchemy 2 访问 PostgreSQL 17，Alembic 管理迁移。 |
| [infra](infra/) | Docker 镜像和 Caddy 同源代理。数据库和私有图片分别持久化。 |
| [scripts](scripts/) | 演示环境恢复、数据准备、备份与交付工具。 |

前端接口类型由 FastAPI 导出的 OpenAPI 描述生成。计划内容与生效区间分别保存，交付与训练开始共用学员级锁，避免过期预览覆盖已开始的训练。设计依据见[架构决策](docs/architecture.md)、[数据模型](docs/database.md)和[接口说明](docs/api.md)。

## 本地开发

准备 Python 3.12、uv、Node.js 24、pnpm 11 和 PostgreSQL 17。先创建空的开发数据库，再安装依赖并配置连接。

```powershell
uv sync --project backend --locked
pnpm --dir frontend install --frozen-lockfile
if (-not (Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
```

在 `backend/.env` 中填写 `DATABASE_URL`。终端一执行迁移并启动 API。

```powershell
uv run --directory backend alembic upgrade head
uv run --directory backend uvicorn app.main:app --host 127.0.0.1 --port 8000
```

终端二启动前端。

```powershell
pnpm --dir frontend dev
```

访问 [http://127.0.0.1:5173/login](http://127.0.0.1:5173/login)。Vite 默认将 `/api/v1` 代理到 `http://127.0.0.1:8000`。变更端口时同步调整前端的 `FN_API_TARGET` 和后端的 `TRUSTED_ORIGINS`。

- 创建管理员可执行 `uv run --directory backend python -m app.bootstrap_admin --email admin@example.com`，按提示设置密码。
- 创建原生开发环境的演示数据可执行 `uv run --directory backend python -m app.demo_seed --output ../.local/demo-native.json`。
- 使用真实 DeepSeek 服务时，在原生环境的 `backend/.env` 或容器环境的 `.env.demo` 配置 `DEEPSEEK_API_KEY`，原生环境重启 API，容器环境重新执行 `docker compose --env-file .env.demo up -d --wait`。密钥仅由后端读取。

## 测试与验证

[封版运行记录](https://github.com/KINMOKUSE1/FitNourish/actions/runs/53274118986)对应 `v1.0.0`（`b83ea04`），通过 181 项后端测试、93 项组件测试和 34 项浏览器用例。后续提交的运行结果见 [GitHub Actions](https://github.com/KINMOKUSE1/FitNourish/actions/workflows/ci.yml)。

**后端测试**需要独立的 PostgreSQL 数据库，库名以 `_test` 结尾。创建测试库后，将示例连接替换为实际连接。

```powershell
$env:TEST_DATABASE_URL = 'postgresql+psycopg://USER:PASSWORD@127.0.0.1:5432/fitnourish_test'
uv run --directory backend pytest
```

**前端检查**使用本地开发步骤安装的依赖。

```powershell
pnpm --dir frontend test
pnpm --dir frontend typecheck
pnpm --dir frontend lint
pnpm --dir frontend build
```

**浏览器测试**使用 Playwright 和 Chrome，会向数据库写入测试数据。请使用独立的端到端测试库，确保运行测试的终端与测试 API 的 `DATABASE_URL` 指向同一库。先完成迁移并启动测试服务，再将 `E2E_BASE_URL` 设为对应的前端地址。

```powershell
pnpm --dir e2e install --frozen-lockfile
pnpm --dir e2e typecheck
pnpm --dir e2e test
```

[持续集成说明](docs/ci.md)列出各任务的依赖及报告位置。[工作流](.github/workflows/ci.yml)包含独立数据库、生产构建、浏览器和容器验证的完整配置。

## 项目资料

- [正式报告（Word）](docs/delivery/第八组-FitNourish-项目考核存档资料.docx) · [打印版（PDF）](docs/delivery/第八组-FitNourish-项目考核存档资料.pdf) · [演示操作稿](docs/delivery/demo-runbook.md)
- [需求规格与十项工作包](docs/delivery/spec-and-plan.md) · [开发过程与 AI 协作](docs/delivery/process-evidence.md) · [交付检查表](docs/delivery/checklist.md)
- [版本冻结与历史归档](docs/release/README.md) · [图片来源](docs/library-media.md) · [shadcn 组件来源](docs/shadcn-preview.md) · [组件许可](frontend/preview/LICENSE-shadcn.md)
