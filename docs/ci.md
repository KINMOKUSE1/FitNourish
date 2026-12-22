# 持续集成

基础工作流见 [ci.yml](../.github/workflows/ci.yml)，使用 GitHub 标准 `ubuntu-24.04` 运行器，不自动部署。继续在本地执行 TDD；CI 从锁文件建立独立环境，负责集成验证。

## 触发与成本

- `Reconstruct`、`codex/**` 的推送，以及目标为 `Reconstruct` 的 PR 触发检查，也可手动运行。
- 功能分支比较相对 `origin/Reconstruct` 的完整改动，PR 比较其目标基线。这样取消旧运行后，前一次提交涉及的模块仍会检查。基线不可用时运行全部检查。
- 纯 Markdown 修改只运行轻量的路径选择测试与汇总。后端修改触发后端、客户端契约及浏览器验证；前端修改触发前端与浏览器验证；仅 `e2e/` 修改只运行浏览器验证；CI 配置修改运行全部检查。
- `Reconstruct` 推送始终运行三类应用检查，容器检查按此次推送的实际差异选择；手动运行全检。同一功能分支的旧运行自动取消，推送和 PR 使用相同分组；`Reconstruct` 运行保留，以免跳过集成提交的验证。
- `infra/`、`scripts/`、Compose、构建忽略规则、CI修改触发容器检查；PWA资源、入口、健康检查、初始化脚本及依赖锁等运行配置变化也触发。普通业务修改继续由三类应用检查覆盖，避免每次重建浏览器镜像。
- 后端、前端在路径选择完成后并行。浏览器验证等相关检查通过后运行。固定的 `CI result` 检查汇总失败、取消与合理跳过的状态，可作为后续分支保护的检查项；本次未修改远程分支保护。

仓库当前默认分支仍为 `main`。[GitHub 的手动运行入口](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow#defining-inputs-for-manually-triggered-workflows)要求该工作流存在于默认分支，因此仅推送到 `Reconstruct` 后先使用 push/PR 触发；本次不改动默认分支或原分支文件。

## 已接入的检查

| 检查 | 内容 |
| --- | --- |
| 后端 | uv 锁定安装、Ruff 静态与格式检查、Pyright、全新 PostgreSQL 17 升级到 Alembic head、模型与迁移差异检查、pytest API/权限/并发回归、运行时 OpenAPI 与提交文件一致性 |
| 前端 | pnpm 冻结安装、ESLint、TypeScript、生成 API 类型差异、Vitest/Testing Library/MSW、生产构建 |
| 浏览器 | 独立 PostgreSQL 17、真实迁移、E2E TypeScript、Playwright 安装 Chrome 与系统依赖、自动启动真实 API/Vite、已有多角色浏览器流程 |
| 容器与可信HTTPS | 独立Compose生产镜像、空库迁移、公开CLI虚构数据、有窗口Chrome实际PWA安装、独立窗口与退出清理、数据库及私有文件备份恢复后一致性；与应用检查并行 |
| CI 自身 | 路径选择、实际 Git 分支累计差异和删除文件、手动全检、失败摘要裁剪 |

后端与浏览器任务各自使用临时 PostgreSQL 服务，测试凭据仅用于该运行器，不需要仓库 Secret。数据库不复用开发数据。浏览器任务禁止 `test.only`，保留零重试，失败会直接暴露。

固定 Node `24.11.0`、pnpm `11.21.0`、Python `3.12` 系列和 uv `0.11.27`。依赖版本以 `backend/uv.lock`、`frontend/pnpm-lock.yaml`、`e2e/pnpm-lock.yaml` 为准。uv 缓存按后端锁文件，pnpm 包缓存按对应锁文件复用，不缓存 `node_modules` 或数据库。Actions 固定到已核验版本的提交 SHA。

## Agent 排错顺序

1. 先用 `gh run list --workflow CI --branch <branch> --limit 5` 找到对应提交，再用 `gh run view <run-id> --json status,conclusion,jobs` 读取状态与失败步骤。
2. 先看运行页面的 `CI result` 和失败任务的 Check results 摘要。摘要包含每步结果和每个失败检查最多 40 行、4000 字符的日志尾部。
3. 信息不足时，用 `gh run view <run-id> --job <job-id> --log-failed` 定向读取失败步骤，或下载该任务的失败 artifact。避免反复读取整份工作流日志。
4. 仅浏览器失败且摘要不足时，查看对应 HTML 报告、截图、错误上下文或 trace。失败 artifact 保留 7 天。容器安装证据另以`runtime-evidence`保留7天，包含安全JSON和安装截图；不上传演示凭据、数据库备份、密钥或用户目录。
5. 本地复现失败检查并修复，先运行受影响测试，必要时做完整回归。用户已永久授权仓库常规推送；创建 PR、部署和改写共享历史仍需单独授权。

API 修改必须重新导出 `backend/openapi.json` 并生成 `frontend/src/api.generated.ts`。CI 使用运行时导出及重新生成后的 Git 差异验证同步关系；摘要只显示变更统计，完整生成差异保存为失败 artifact 的 patch。目前不做跨发布版本的自动兼容性判定。

## 后续扩展

新增业务继续扩充 API、组件和关键端到端用例。视觉回归在视觉设计确认后引入 Storybook/Playwright，固定浏览器、字体、视口、时间与虚构数据，经人工确认后建立基线。当前截图用于失败诊断，不作为已完成的视觉回归。

相关官方依据见 [依赖缓存](https://github.com/actions/setup-node#caching-global-packages-data)、[并发取消](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)和 [Playwright CI](https://playwright.dev/docs/ci-intro)。

## 本轮验证与审查

本轮对应 [#66](https://github.com/KINMOKUSE1/FitNourish/issues/66)，以 `47d6515` 为审查基线，仅检查 CI 及必要的检查配置和指引。主 Agent 在同一上下文中分别完成以下两轮检查，没有调用子 Agent。

### Standards

检查工程约定、现有测试入口、配置重复与无必要抽象。明确 Ruff 的第一方 `app` 包和配置路径，消除从不同目录运行时的分类差异；没有修改业务逻辑。Actions 固定 SHA，默认只读权限，现有工作树和研究文件保留。无未解决的代码规范发现。

### Spec

逐项核对本轮七项工程要求。Ubuntu、缓存、并行、路径判断、取消过期运行、静态/类型/迁移/测试/构建、精简摘要及测试扩展均已配置；累计分支差异避免取消运行后漏掉早先改动。没有自动部署或改动原分支。云端验收发现并修复了健康检查参数解析与浏览器测试等待条件两项问题，修复后完整复验通过。

验证采用独立 Ubuntu 24.04 容器、冻结的依赖、两个全新 PostgreSQL 数据库和真实 Chrome；这是本地 Linux 集成验证，不替代 GitHub 托管运行。工作流另外通过 actionlint 1.7.12 检查。

| 本地 Linux 验证 | 结果 |
| --- | --- |
| CI 路径选择、Git 累计差异与摘要测试 | 10/10 通过 |
| 后端 API、权限及并发回归 | 57/57 通过 |
| 前端组件与交互回归 | 34/34 通过 |
| 自动启停服务后的 Chrome 关键端到端 | 12/12 通过，无跳过、零重试 |
| Ruff、Pyright、ESLint、前端及 E2E TypeScript | 通过 |
| 全新数据库迁移、Alembic 模型差异检查 | 通过 |
| 运行时 OpenAPI 与生成客户端同步 | 通过 |
| Vite 生产构建 | 通过 |

本地另外实际执行了模拟失败的摘要输出，确认只输出失败步骤的末尾内容。日志保留既有 TestClient 弃用、路由测试 HydrateFallback 提示、Zod 注释与构建包体积警告；没有在本轮升级业务依赖。

本地审查结论为 Standards 0 项未解决发现，Spec 0 项已确认的代码缺陷。随后用户永久授权常规推送，已开始云端验收；没有创建 PR 或部署。

首次云端运行发现 Actions 对服务容器 `options` 的单引号解析与 shell 不同，导致 Docker 把 `-U` 误作自身参数。已把 PostgreSQL 健康检查改为双引号，并让摘要和 artifact 步骤仅在 checkout 成功后执行，避免容器尚未初始化时出现次生错误。

浏览器回归另发现撤销邀请测试在事务完成前就打开学员预览。trace 显示预览早于撤销完成约 20 毫秒。测试已改为等待页面显示“已撤销”，保留原失败断言和零重试。

| GitHub 托管验收 | 证据 |
| --- | --- |
| 完整 CI 通过 | [50744669542](https://github.com/KINMOKUSE1/FitNourish/actions/runs/50744669542)，提交 `9741f28`，所有任务 success，含真实数据库与 12 项浏览器测试 |
| 自动取消过期运行 | 新提交触发后，[50743227633](https://github.com/KINMOKUSE1/FitNourish/actions/runs/50743227633) 自动 cancelled，没有人工取消 |
| 缓存复用 | 同分支 uv、pnpm 缓存的 `last_accessed_at` 分别更新到 `2026-12-21T06:32:13Z`、`06:32:03Z`，晚于缓存创建时间；独立浏览器任务也复用后端缓存 |
| 前后端并行 | 同一次运行的 Backend 与 Frontend 任务在选择检查完成后同时执行 |

云端复验后的 Standards 无未解决发现，Spec 两项确认问题已修复，无未解决验收缺口。最终 `Reconstruct` 集成运行链接与关闭记录见 #66。没有创建 PR、改动原分支或部署。
