# FitNourish

## Project context

- 本项目在 `Reconstruct` 分支上独立重构。
- 不读取原分支的开发文件、设计文档和历史 Issue。
- 产品定位与范围见 [docs/product.md](docs/product.md)。
- 技术选型以 [docs/tech-stack.md](docs/tech-stack.md) 为准。A1–A10 见[已确认的架构决策](docs/architecture.md#已确认的架构决策)，接口草案中的未决细节随对应任务核对。
- 用户已解除集中 UI/UX 设计确认前的编码暂停，按已解阻任务采用基础组件推进，后续再集中打磨视觉与交互。临时原型仅作参考。
- 项目由一名开发者独立完成。
- 使用 `kmks-flow` 选择和推进工程工作流。

## Agent skills

### Issue tracker

使用 `KINMOKUSE1/FitNourish` 的 GitHub Issues 管理需求规格、决策和开发任务。详见 [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md)。

### Triage labels

采用 KMKS 默认的五种状态标签和两种分类标签。详见 [docs/agents/triage-labels.md](docs/agents/triage-labels.md)。

### Domain docs

采用 single-context 领域文档结构。详见 [docs/agents/domain.md](docs/agents/domain.md)。

### CI

保留本地 TDD，GitHub Actions 验证独立环境。Agent 先读取检查状态和失败摘要，信息不足时再定向读取失败步骤、报告或截图，避免重复读取完整日志。触发规则、检查范围与扩展计划见 [docs/ci.md](docs/ci.md)。
