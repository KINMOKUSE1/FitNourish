# FitNourish 技术选型

**2026-12-20 确认 · Reconstruct · 课程演示版**

本页是八轮技术选型的依据。确认技术方向不代表已经安装依赖或完成实现。仅固定明确选定的版本，其余版本在工程初始化时验证兼容性并写入锁文件。

业务范围见[产品定位](product.md)和[正式规格](https://github.com/KINMOKUSE1/FitNourish/issues/47)。十项[架构决策](architecture.md#已确认的架构决策)已确认。具体字段仍需与最终界面流程核对。

## T1 · 前端基础

| 采用 | 用途与取舍 |
| --- | --- |
| TypeScript 严格模式、React、Vite | 登录后的业务系统采用 SPA。前端开发与 FastAPI 分离，无需再维护 SSR 运行服务。 |
| React Router 的 Data Mode | 按角色组织嵌套路由。学员、日期、可分享的筛选条件进入 URL，路由入口校验登录状态。 |
| 基础 PWA | 提供清单、图标和独立窗口启动。安装能力按浏览器与 HTTPS 环境验收。暂缓离线写入和冲突同步，不缓存私人 API 响应或照片。 |

## T2 · 界面与设计

| 采用 | 用途与取舍 |
| --- | --- |
| Figma、CSS Variables、Tailwind CSS | 颜色、字体、间距、圆角等由用户的设计稿决定，统一落到语义变量与样式规则。 |
| shadcn/ui、Radix UI | 选择需要的基础组件，复用对话框、焦点和键盘等行为。项目负责维护引入的组件源码。训练逐组录入、按餐纠错和照片对比按业务独立设计。 |
| Lucide React、CSS Transitions、Motion | 图标风格统一。简单状态变化用 CSS，布局和组件动画按需使用 Motion，保留减少动态效果的路径。 |
| Apache ECharts、自定义业务日历、dnd-kit、TanStack Table | 图表表达训练与营养趋势。日历同时承载计划、实绩与版本变化。拖拽编排须保留按钮或键盘操作。表格用于管理和筛选。 |
| Storybook | 展示通用组件和业务组件的正常、空、缺失、加载、失败及权限状态，作为设计验收入口。 |

**设计推进方式**　用户已解除集中设计确认前的编码暂停。#48 先采用基础组件实现页面流程、交互状态和响应式布局，后续再集中打磨视觉规范与组件。现有[原型记录](interaction.md)仅供参考，其他任务仍需核对接口与依赖。

## T3 · 前端数据流

| 数据类别 | 责任 |
| --- | --- |
| 服务端资源 | TanStack Query 统一查询、缓存与失效。路由加载复用同一查询定义，避免两份数据源。账号或关系改变时清理对应私人缓存。 |
| 页面、编辑与跨页状态 | 优先使用 React 的 useState、useReducer。只有真正跨组件共享且不能由 URL、查询或表单承载时才引入 Zustand。 |
| 输入 | React Hook Form 管理动态动作组和餐次，Zod 做输入反馈。业务资格与权限以服务端为准。 |
| 契约 | FastAPI / Pydantic → OpenAPI → openapi-typescript → openapi-fetch → TanStack Query。避免手工复制传输类型。 |
| 日期 | Day.js 处理展示和日历。UTC 时间点与北京时间业务日期分别建模。 |

## T4 · 后端

- Python 3.12、FastAPI、Uvicorn、Pydantic、pydantic-settings。按业务组织模块化单体，共用事务，按需划分内部层次。
- SQLAlchemy 2 同步访问，Psycopg 3 驱动，Alembic 管理结构演进。同步数据库路径不直接阻塞异步事件循环。模型网络调用使用异步客户端。
- 服务端 Session、HttpOnly Cookie、成熟库的 Argon2id 密码处理、CSRF 防护。角色限制可做的操作，资源归属、当前关系和单张授权限制可见数据。

## T5 · 数据与运行设施

- 开发、集成测试和演示统一使用 PostgreSQL。选择依据是单次邀请、每人一段有效关系、计划区间防重叠以及历史聚合。替代此前的 SQLite 草案，不维护双数据库兼容层。
- 原图与缩略图放在服务端私有目录。数据库保存标识、所有权和授权。必须经后端授权读取。备份包含数据库与文件。
- 消息采用 HTTP 轮询并在窗口重新获得焦点时刷新。暂不引入 Redis、WebSocket 和独立对象存储。需要跨实例协调、实时延迟目标或多机存储时再评估。

## T6 · AI

模型 SDK 经服务端适配器调用，Pydantic 校验结构，业务模块核对条目标识、单位、日期与已知限制，教练审核后才可交付。使用数据库筛选结构化信息。初期采用有超时控制的异步请求，保留原草稿和手工路径。

暂缓完整 Agent 框架、RAG、向量数据库及独立任务队列。用户本轮确认使用 DeepSeek V4.1 Flash，无单次调用成本上限。按[官方接入文档](https://api-docs.deepseek.com/zh-cn/)使用 OpenAI 兼容地址 `https://api.deepseek.com`、模型标识 `deepseek-flash`（当前映射 V4.1-Flash-1214）；别名可能随供应商更新，真实验收记录响应中的模型和用量。使用 JSON Output 后仍须 Pydantic 与业务规则校验，不把有效 JSON 当作有效计划。密钥仅通过后端本地环境配置，不进入聊天、前端或 Git。

接入时验证中文两类计划、修改与总结、结构化成功率、延迟和实际用量；无成本上限不改变超时、长度及失败保护。预制样例不能代替真实模型验收。

## T7 · 工程化与测试

| 采用 | 目的 |
| --- | --- |
| 单一 Git 仓库、pnpm、uv | 前端锁定 pnpm-lock.yaml，后端以 pyproject.toml 和 uv.lock 管理环境。暂不增加工作区编排工具。 |
| ESLint、Prettier、TypeScript、Ruff、Pyright、EditorConfig、pre-commit | 统一格式，提交前运行轻量检查，完整检查留给 CI。 |
| Swagger UI、Bruno | 探索接口与复现跨角色请求，示例不带真实凭据。 |
| Vitest、React Testing Library、MSW | 分别验证前端计算、用户操作和接口异常。 |
| pytest、HTTPX、独立 PostgreSQL | 通过真实迁移、独立事务和多个会话验证 API、权限、约束及并发。 |
| Playwright、Storybook | 走查教练与学员独立会话。视觉回归使用确认过的设计，固定浏览器、字体、运行环境、日期和样例。 |
| GitHub Actions | 前端检查与构建、后端检查与迁移、契约差异、关键端到端和视觉回归。CI 不自动部署。 |

基础 CI 已接入静态检查、类型检查、真实 PostgreSQL 迁移及测试、构建、契约同步与已有关键端到端。触发、缓存和失败摘要见[持续集成](ci.md)。视觉回归待视觉设计确认后建立基线。

## T8 · 开发与交付

开发时 Windows 原生运行 Vite 与 Uvicorn，Docker 运行 PostgreSQL。演示采用 Docker Compose，由 Caddy 提供 React 静态资源并按同源路径代理 FastAPI，持久化数据库和私有文件。支持本机复现及局域网手机访问，安装体验另测可信 HTTPS。公网部署暂不纳入必交范围。

交付时要验证环境样例、空库迁移、虚构数据初始化、健康检查、日志脱敏、备份和恢复。用户已永久授权仓库常规推送，以及批次审查和回归后的本地合并；创建 PR、部署和改写共享历史仍需单独授权。
