# 开发过程与 AI 协作证据

## 开发主线

需求通过 GitHub Issue 记录，先确定用户故事与 AC，再拆分开发任务。开发从账号和指导关系开始，逐步接通档案、资源、计划、执行、沟通、进度与 AI；随后完成教练桌面和学员手机界面，最后集中处理前端回归与状态恢复。

| 阶段 | 可核对的产物 | 关键提交／证据 |
| --- | --- | --- |
| 需求分析 | 用户故事、23 条 AC、领域词汇、研究与场景 | [Spec #47](https://github.com/KINMOKUSE1/FitNourish/issues/47)、[词汇表](../../GLOSSARY.md)、docs/research |
| 技术设计 | 十项架构决策、数据库、接口与同源部署 | [架构](../architecture.md)、[数据模型](../database.md)、[接口](../api.md) |
| 核心业务集成 | 账号到阶段复盘的跨角色链路 | `acf44dd`；[集成验收](../implementation/65-acceptance.md) |
| 教练工作区 | 二级导航、工作台、计划编排、消息与图表 | `5e0f29c`；[阶段经验](../coach-frontend-retrospective.md) |
| 学员手机体验 | 今日、执行、餐食、消息、进度、资料与账号 | `3a7ca8e`、`5c0f568`、`55ef38a`、`9fe8564`、`6bd5395`、`dc52b25` |
| 数据准备 | 两周历史、未来安排、可读资源与交流 | `d07d9e9`；[模拟数据](../student-demo-data.md) |
| 前端集中回归 | 93 项组件测试、34 项浏览器用例与问题修复 | `241e498`；[完整记录](../implementation/frontend-regression-2027-01-02.md) |
| 交付整理 | 当前规格、任务映射、存档文档、README 与操作交接 | 本目录与当前交付提交 |

## 历史 PR 与本次成果如何对应

历史团队开发过程已有真实合并记录，保留其成员和时间。它们用于证明早期协作过程；当前源代码和当前测试结果通过对应提交独立追溯，不把历史 PR 的结果当作本轮界面的验证。

| 历史 PR | 内容 | 当前对应 |
| --- | --- | --- |
| [#35](https://github.com/KINMOKUSE1/FitNourish/pull/35) | 初期可运行功能与验收 | 账号、指导、计划和记录主线 |
| [#79](https://github.com/KINMOKUSE1/FitNourish/pull/79)、[#101](https://github.com/KINMOKUSE1/FitNourish/pull/101) | 增量计划、迁移与执行证据 | 当前 Alembic 迁移和数据库交接 |
| [#90](https://github.com/KINMOKUSE1/FitNourish/pull/90)、[#91](https://github.com/KINMOKUSE1/FitNourish/pull/91) | 邀请、档案与目标 | T02／T03 |
| [#92](https://github.com/KINMOKUSE1/FitNourish/pull/92)、[#93](https://github.com/KINMOKUSE1/FitNourish/pull/93)、[#94](https://github.com/KINMOKUSE1/FitNourish/pull/94) | 版本、资源与双计划 | T04／T05 |
| [#95](https://github.com/KINMOKUSE1/FitNourish/pull/95)、[#96](https://github.com/KINMOKUSE1/FitNourish/pull/96)、[#98](https://github.com/KINMOKUSE1/FitNourish/pull/98) | 记录、沟通与照片 | T06–T09 |
| [#99](https://github.com/KINMOKUSE1/FitNourish/pull/99)、[#102](https://github.com/KINMOKUSE1/FitNourish/pull/102) | AI 回归与人工确认 | T10 与过程记录 |

上表 PR 状态已经通过 GitHub CLI 读取核对，均为 MERGED。当前实现、自动化检查和材料均通过对应Git提交与CI运行记录追溯。

## AI 协作方式

6.3 Astra负责前置工作：需求访谈与用户故事、训练和营养领域建模、竞品手机／桌面场景研究、信息架构和操作流程、技术选型与架构决策、数据库与接口设计、Spec／AC、任务依赖及测试方案。

6.1 Sol负责全部代码实现：FastAPI模块与数据库迁移、React三角色页面、共享组件与图表、模型适配器、演示数据、运行脚本和各层自动化测试，并完成联调、错误修复和统一CI接入。开发者负责需求决策、界面审阅、业务取舍和验收。

产品内AI使用DeepSeek，按输入快照、结构化生成、草稿采纳和阶段复盘组织。技术细节及界面见[存档报告](project-report.md)第五章。

## Spec 坏点与 AI 偏差回写

| 实际问题 | 证据与影响 | 修正 | 后续实际使用 |
| --- | --- | --- | --- |
| 将资料缺项、AI 建议和交付冲突混成一套阻塞 | 结果页出现多条“不足”，计划已生成却难以采纳 | 区分起草与正式交付；补充建议不阻止转私人稿 | `c030d90`、`7b123e6`；当前 AC-05／19 |
| AI 把无记录日直接当作未执行，复述大量统计字段 | 阶段总结冗长，关键下一步被淹没 | 固定统计由服务端提供，模型只写简短观察和可执行建议 | [阶段复盘说明](../research/stage-review-workspace.md)；当前复盘结果／数据依据两视图 |
| 新旧消息入口混杂 | 从工作台、记录页和消息中心进入时上下文不同 | 私聊按指导关系、评论按记录组织，共享会话组件与入口状态 | [聊天组织](../research/chat-organization.md)；messages.spec.ts |
| 复制模板或营养日可能被误解为共享编辑 | 用户难以判断编辑影响 | 按值复制，分别保存；显示明确日期与目标 | plans.spec.ts、templates.spec.ts |
| 测试中精确文字定位忽略嵌套单位 | 营养数值可见但断言失败 | 按用户可见的控件与语义定位，实际执行复制流程 | `241e498`；计划与进度定向复验 |
| 只验证页面可用，遗漏配色异常 | `/student/` 的末尾斜杠使布局误入旧样式分支 | 统一学生工作区路径判断，增加主色与旧样式隔离断言 | mobile-navigation.spec.ts；交付截图检查计算样式 |

这些问题作为后续验收条件持续使用：检查具体数据变化、保留未保存输入、区分目标与实绩、按用户入口验证路由、同时核对计算样式与截图。

## 可直接讲清的三个技术取舍

1. **模块化单体**：账号、关系、计划与记录共享数据库事务，学校项目能完整实现一致性，无需运维多个服务。
2. **快照与有效区间**：计划内容冻结，未来生效区间独立调整，既能改安排又保留历史实绩。
3. **轮询与按范围查询**：消息通过增量拉取和聚焦刷新保持更新；日历按日期范围读取，减少首次加载和状态协调成本。
