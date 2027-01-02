# FitNourish

面向独立健身教练与学员的训练、营养与进度协作应用。

教练在电脑上制定和交付计划，学员在手机上逐组记录训练、按餐记录饮食；双方通过私聊和记录评论交流，再结合身体数据与阶段复盘调整安排。

![教练工作台](docs/delivery/assets/coach-dashboard.png)

| 学员今日 | 进度与目标 | 消息 |
| --- | --- | --- |
| ![学员今日](docs/delivery/assets/student-today.png) | ![学员进度](docs/delivery/assets/student-progress.png) | ![学员消息](docs/delivery/assets/student-messages.png) |

以上为当前应用的实际页面，使用固定在 2026-12-31 的模拟账号资料。

## 产品能力

| 角色 | 主要能力 |
| --- | --- |
| 教练 | 学员与邀请管理、档案查看、私人备注、训练模板、训练／营养计划编排与交付、执行分析、私聊与记录评论、AI 起草和阶段复盘 |
| 学员 | 今日安排与日历、逐组训练与续练、自主训练、饮食登记与纠错、训练饮食历史、进度图表、体测与目标、照片对比、教练与邀请、消息、个人资料与账号设置 |
| 管理员 | 账号禁用／恢复与临时凭据、指导关系概览、公共动作和食物的版本维护与启停 |

计划目标与实际记录分别保存。模板复制后独立编辑，计划调整保留历史快照。照片按张分享；更换教练后按数据归属重新控制访问。AI 建议先进入教练私人草稿，由教练编辑并交付。

## 技术与目录

React 19、TypeScript、Vite、Tailwind CSS 4、shadcn/ui／Radix UI、TanStack Query／Table、React Hook Form、Zod、ECharts；Python 3.12、FastAPI、SQLAlchemy 2、Alembic、PostgreSQL 17。DeepSeek 通过服务端适配器接入，Docker Compose 与 Caddy 提供同源演示环境。

```text
frontend/        三角色页面、共享组件、查询与生成的接口类型
backend/app/     账号、关系、档案、资源、计划、记录、沟通和 AI
backend/tests/   API、事务、权限与并发测试
backend/migrations/  Alembic 数据库迁移
e2e/             Playwright 跨角色业务与移动端回归
scripts/         演示恢复、数据准备、备份与截图工具
infra/           Docker、Caddy 和环境样例
docs/delivery/   存档文档、规格任务映射、测试证据和操作交接
```

## 本机快速运行

需要 Python 3.12、uv、Node.js 24、pnpm、PostgreSQL 17；推荐使用 Docker Desktop 管理演示数据库。全部命令从仓库根目录执行。

已有本机演示环境：

```powershell
pwsh -File scripts/start-shadcn.ps1
```

访问 <http://127.0.0.78:5178/login>。账号保存在本机 `.local/demo.json`；凭据通过私有交接文件提供。恢复脚本保留已有数据和账号，不重复初始化。

新环境可使用容器方式：

```powershell
Copy-Item infra/.env.example .env.demo
# 编辑 .env.demo，设置自己的 POSTGRES_PASSWORD
docker compose --env-file .env.demo up -d --build --wait
```

访问 <https://localhost:8443>。首次初始化五角色场景、HTTPS 与备份恢复步骤见 [运行交接](docs/delivery/operations.md)及[容器演示指南](docs/demo.md)。当前丰富的两周模拟数据见[数据说明](docs/student-demo-data.md)。

原生开发方式：

```powershell
uv sync --project backend --locked
pnpm --dir frontend install --frozen-lockfile
# 按 backend/.env.example 设置 backend/.env 的数据库连接
Push-Location backend
uv run alembic upgrade head
uv run uvicorn app.main:app --host 127.0.0.1 --port 8000
Pop-Location
# 另一个终端
pnpm --dir frontend dev
```

访问 <http://127.0.0.1:5173/login>。前端默认把 `/api/v1` 代理至 8000；使用其他后端端口时设置 `FN_API_TARGET`，后端 `TRUSTED_ORIGINS` 对应实际前端来源。管理员通过 `uv run --directory backend python -m app.bootstrap_admin --email admin@example.com` 预置。

模型配置在后端本地环境设置 `DEEPSEEK_API_KEY`，模型与请求参数见 `backend/.env.example`。界面提供真实生成与显式样例模式，样例有独立来源标识。账号口令、数据库配置、密钥和私有图片均不写入仓库。

## 验证

```powershell
pnpm --dir frontend test
pnpm --dir frontend typecheck
pnpm --dir frontend lint
pnpm --dir frontend build
pnpm --dir e2e install --frozen-lockfile
pnpm --dir e2e typecheck
# 使用独立的测试服务与数据库设置 E2E_BASE_URL 后执行
pnpm --dir e2e test
```

当前测试统一接入[GitHub Actions](https://github.com/KINMOKUSE1/FitNourish/actions)：完整API、组件、生产构建浏览器链路、类型／静态检查、契约同步，以及容器、HTTPS/PWA与备份恢复使用同一套工作流。覆盖181项后端测试、93项组件测试和34项浏览器用例，详细运行与报告见[交付验证](docs/delivery/validation.md)。

后端测试使用名称以 `_test` 结尾的独立 PostgreSQL 数据库：

```powershell
$env:TEST_DATABASE_URL = 'postgresql+psycopg://USER:PASSWORD@127.0.0.1:5432/fitnourish_test'
uv run --directory backend pytest
```

## 交付与工程资料

- [交付材料入口](docs/delivery/README.md)：第八组标准存档文档、操作稿、检查表。
- [产品规格与十项任务](docs/delivery/spec-and-plan.md)：23 条 AC、任务与代码测试的对应关系。
- [开发过程与 AI 协作](docs/delivery/process-evidence.md)：关键决策、真实纠错案例、提交及历史 PR。
- [演示操作稿](docs/delivery/demo-runbook.md)：三分钟链路、数据变化、失败分支和答辩问答。
- [系统架构](docs/architecture.md)、[数据模型](docs/database.md)、[接口说明](docs/api.md)。
- [图片来源](docs/library-media.md)、[shadcn 组件来源](docs/shadcn-preview.md)与 [shadcn 许可](frontend/preview/LICENSE-shadcn.md)。

正式交付分支为 `main`，封版标签为 `v1.0.0`。旧版本通过 `archive/20270102/*` 标签保留；分支整合、恢复入口与封版核验见[封版说明](docs/release/README.md)。交付源码基线、测试证据和材料对应关系见[交付检查表](docs/delivery/checklist.md)。
