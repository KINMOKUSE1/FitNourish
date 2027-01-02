# Issue 收口与当前成果对照

收口依据：当前产品、[23 条 AC 与十项任务](spec-and-plan.md)、源码 `329c8d8` 与[验证记录](validation.md)。保留原成员、历史正文与历史 PR，当前界面和测试结论以本轮交付记录为准。

十个仍开放的 MVP2 任务已经完成目标对照，并按当前交付成果收口。旧任务中的技术路径、文件名与交互约定由现行规格替代，历史过程记录保留原貌。

| Issue | 当前能力 | 历史合并 PR | 当前证据 | 处理 |
| --- | --- | --- | --- | --- |
| [#80](https://github.com/KINMOKUSE1/FitNourish/issues/80) 数据库与运行迁移 | Alembic 空库迁移、数据库约束、成套备份与恢复 | [#79](https://github.com/KINMOKUSE1/FitNourish/pull/79) | [docs/implementation/65-acceptance.md](https://github.com/KINMOKUSE1/FitNourish/blob/design/shadcn/docs/implementation/65-acceptance.md) | 按当前成果完成收口 |
| [#81](https://github.com/KINMOKUSE1/FitNourish/issues/81) 邀请与指导关系 | 单次邀请、关系切换、通知与历史共享权限 | [#90](https://github.com/KINMOKUSE1/FitNourish/pull/90) | [e2e/relationships.spec.ts](https://github.com/KINMOKUSE1/FitNourish/blob/design/shadcn/e2e/relationships.spec.ts) | 按当前成果完成收口 |
| [#82](https://github.com/KINMOKUSE1/FitNourish/issues/82) 档案、体测与目标 | 分步填写、测量补录、目标进度与只读指导 | [#91](https://github.com/KINMOKUSE1/FitNourish/pull/91) | [e2e/profiles.spec.ts](https://github.com/KINMOKUSE1/FitNourish/blob/design/shadcn/e2e/profiles.spec.ts) | 按当前成果完成收口 |
| [#83](https://github.com/KINMOKUSE1/FitNourish/issues/83) 计划版本与未来变更 | 不可变快照、独立生效区间、替换与停止安排 | [#92](https://github.com/KINMOKUSE1/FitNourish/pull/92) | [e2e/lifecycle.spec.ts](https://github.com/KINMOKUSE1/FitNourish/blob/design/shadcn/e2e/lifecycle.spec.ts) | 按当前成果完成收口 |
| [#84](https://github.com/KINMOKUSE1/FitNourish/issues/84) 资源与私人模板 | 版本化公共动作／食物库、启停和独立模板复制 | [#93](https://github.com/KINMOKUSE1/FitNourish/pull/93) | [e2e/templates.spec.ts](https://github.com/KINMOKUSE1/FitNourish/blob/design/shadcn/e2e/templates.spec.ts) | 按当前成果完成收口 |
| [#85](https://github.com/KINMOKUSE1/FitNourish/issues/85) 训练与营养交付 | 两类私人草稿、预览确认交付与AI采纳到草稿 | [#94](https://github.com/KINMOKUSE1/FitNourish/pull/94) | [e2e/plans.spec.ts](https://github.com/KINMOKUSE1/FitNourish/blob/design/shadcn/e2e/plans.spec.ts) | 按当前成果完成收口 |
| [#86](https://github.com/KINMOKUSE1/FitNourish/issues/86) 训练与饮食记录 | 逐组实绩、按餐克数、刷新续练和重试去重；日历按当前记录口径展示任务状态 | [#95](https://github.com/KINMOKUSE1/FitNourish/pull/95) | [e2e/workouts.spec.ts](https://github.com/KINMOKUSE1/FitNourish/blob/design/shadcn/e2e/workouts.spec.ts) | 按当前成果完成收口 |
| [#87](https://github.com/KINMOKUSE1/FitNourish/issues/87) 评论与私聊 | 按指导关系私聊、按记录评论、分别未读和失败重试 | [#96](https://github.com/KINMOKUSE1/FitNourish/pull/96) | [e2e/messages.spec.ts](https://github.com/KINMOKUSE1/FitNourish/blob/design/shadcn/e2e/messages.spec.ts) | 按当前成果完成收口 |
| [#88](https://github.com/KINMOKUSE1/FitNourish/issues/88) 照片与逐张授权 | 同角度对比、单张分享和撤回、原图与缩略图访问控制 | [#98](https://github.com/KINMOKUSE1/FitNourish/pull/98) | [e2e/photos.spec.ts](https://github.com/KINMOKUSE1/FitNourish/blob/design/shadcn/e2e/photos.spec.ts) | 按当前成果完成收口 |
| [#89](https://github.com/KINMOKUSE1/FitNourish/issues/89) AI与完整回归 | 真实模型与样例标识、起草采纳、阶段复盘及跨角色回归 | [#99](https://github.com/KINMOKUSE1/FitNourish/pull/99) | [docs/delivery/validation.md](https://github.com/KINMOKUSE1/FitNourish/blob/design/shadcn/docs/delivery/validation.md) | 按当前成果完成收口 |

## 规格入口

Spec #47 更新为当前产品规格、23 条 AC、10 项工作包与测试索引，保留历史评论。详细实现 Issue #48–#67 已关闭，无需重复操作。

本次操作只维护 Issue 与材料，不合并、删除或改写其他分支，不新建 PR。

## GitHub 回读确认

10个任务（#80–#89）均为 CLOSED；Spec #47为 CLOSED，含23条已勾选AC。具体回读时间、任务链接与状态见[结构化记录](issue-status.json)。
