# FitNourish

## Project context

- 本项目在 `Reconstruct` 分支上独立重构。
- 不读取原分支的开发文件、设计文档和历史 Issue。
- 产品定位与范围见 [docs/product.md](docs/product.md)。
- 技术选型以 [docs/tech-stack.md](docs/tech-stack.md) 为准。A1–A10 见[已确认的架构决策](docs/architecture.md#已确认的架构决策)，接口草案中的未决细节随对应任务核对。
- 视觉与交互设计、前端实现及审查先读 [界面设计指引](docs/agents/ui-design.md)，按已确认的信息架构工作。临时原型和候选视觉方案须与正式实现区分。
- 项目由一名开发者独立完成。
- 使用 `kmks-flow` 选择和推进工程工作流。

## Working agreement

- 主 Agent 顺序开发、执行 TDD 和联调，不使用子 Agent。
- 完整审查放在一批相关功能集成后、合回 `Reconstruct` 前，由主 Agent 分别检查代码规范与需求符合性。修复确认的问题并完成回归后，已授权自主本地合并。
- 用户永久授权向 `KINMOKUSE1/FitNourish` 常规推送，不再逐次确认。创建 PR 和部署仍需单独授权；改写共享历史和丢弃既有成果仍需明确授权。

## Agent skills

### Issue tracker

使用 `KINMOKUSE1/FitNourish` 的 GitHub Issues 管理需求规格、决策和开发任务。详见 [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md)。

### Triage labels

采用 KMKS 默认的五种状态标签和两种分类标签。详见 [docs/agents/triage-labels.md](docs/agents/triage-labels.md)。

### Domain docs

采用 single-context 领域文档结构。详见 [docs/agents/domain.md](docs/agents/domain.md)。

### CI

保留本地 TDD，GitHub Actions 验证独立环境。Agent 先读取检查状态和失败摘要，信息不足时再定向读取失败步骤、报告或截图，避免重复读取完整日志。触发规则、检查范围与扩展计划见 [docs/ci.md](docs/ci.md)。
