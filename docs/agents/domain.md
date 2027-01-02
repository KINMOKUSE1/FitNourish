# Domain Docs

## Context

FitNourish 采用单一领域上下文。

## Before exploring

探索项目或进行设计前，阅读以下相关材料。

- [GLOSSARY.md](../../GLOSSARY.md)
- [docs/product.md](../product.md)
- [已确认的技术选型](../tech-stack.md)
- [共享架构](../architecture.md)
- [数据库设计与关键约束](../database.md)
- [HTTP 接口清单](../api.md)及[核心 OpenAPI 评审稿](../openapi-core.yaml)
- [双端信息架构与业务流程](../information-architecture.md)
- [需求规格与开发任务](https://github.com/KINMOKUSE1/FitNourish/issues/47)
- `docs/adr/` 下与当前任务相关的决策记录
- 已存在的相关架构、数据模型和 API 契约

尚未产生的文档可以跳过。

## File structure

- `GLOSSARY.md`
- `docs/adr/NNNN-decision-name.md`

## Domain language

- Issue、需求规格、代码和测试使用统一的领域术语。
- 遵循 `GLOSSARY.md` 中已经确定的术语定义。
- 新的领域概念通过 `kmks-domain-modeling` 澄清。
- 术语确认后及时更新词汇表。
- 词汇表仅记录领域概念。

## Flag ADR conflicts

- 重要且难以逆转的架构决策使用 ADR 记录。
- ADR 按顺序编号，首次记录时创建 `docs/adr/`。
- 遇到现有 ADR 冲突时明确指出并重新讨论。
- 不静默覆盖已有决策。
