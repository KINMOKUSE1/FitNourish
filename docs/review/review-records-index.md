# T01–T12 评审记录索引

- 生成日期：2026-12-02（查漏补缺时补齐）
- 为什么要这份索引：12 份评审记录**分散在 12 个任务分支**，验收对照表与合并清单都引用了它们，但没有一个地方能直接看到"哪份记录在哪、结论是什么"。直接把所有记录复制进当前分支会污染 T12 的 PR 范围（8 → 24 文件）并在合并时产生 add/add 冲突，因此改用索引指向原分支。
- 查看方式：`git show <分支名>:docs/review/<文件名>`（仓库根目录执行）。

---

## 一、16 份评审记录的分布

| 任务 | PR | 所在分支 | 评审记录文件 | Agent 结论建议 | 人工裁决 |
| --- | --- | --- | --- | --- | --- |
| T01 | #21 | `feature/issue-9-login-session` | `pr-21.md` | 整改（B1 测试自适配） | 整改完成、复测通过 |
| T01 | #21 | 同上 | `t01-s3-test-generation.md` | —（S3 执行记录） | 用户直接判定通过 |
| T01 | #21 | 同上 | `t01-s4-confirmation.md` | —（S4 确认记录） | 用户直接判定通过，未逐条核对 |
| T01 | #21 | 同上 | `t01-s5-implementation.md` | —（S5 实现 + S6 跑测记录） | — |
| T01 | #21 | 同上 | `t01-s7-push-pr.md` | —（S7 执行记录） | — |
| T02 | #22 | `feature/issue-10-admin-accounts-catalog` | `t02-s3-s8.md` | 通过（附技术债） | 通过（D1–D4） |
| T03 | #23 | `feature/issue-11-profiles` | `t03-s3-s8.md` | 通过（附技术债与门禁） | 通过（D1–D4） |
| T04 | #24 | `feature/issue-12-coaching-relationship` | `t04-s3-s8.md` | 通过（读取契约），真实验收阻塞 | 通过（读取契约范围） |
| T05 | #25 | `feature/issue-13-ai-training-draft` | `t05-s3-s8.md` | 通过（替身样例），真实 AI 阻塞 | 通过（替身样例范围） |
| T06 | #26 | `feature/issue-14-training-draft-publish` | `t06-s3-s8.md` | 通过（样例），S03 阻塞 | 通过（样例验证范围） |
| T07 | #27 | `feature/issue-15-published-training-query` | `t07-s3-s8.md` | 通过（样例读取契约），S02/S03/S04 阻塞 | 通过（样例读取契约范围） |
| T08 | #28 | `feature/issue-16-manual-nutrition-publish` | `t08-s3-s8.md` | 通过（样例），S02/S03/S04 阻塞 | 通过（样例范围） |
| T09 | #29 | `feature/issue-17-ai-nutrition-draft` | `t09-s3-s8.md` | 通过（替身样例），真实 AI 阻塞 | 通过（替身样例范围） |
| T10 | #30 | `feature/issue-18-execution-records` | `t10-s3-s8.md` | 通过（样例），S02/S03 阻塞 | 通过（样例范围） |
| T11 | #31 | `feature/issue-19-record-feedback` | `t11-s3-s8.md` | 通过（样例），S02 阻塞 | 通过（样例范围） |
| T12 | #32 | `feature/issue-20-progress-view` | `t12-s3-s8.md` | 通过（样例只读聚合），S02/S03 阻塞 | 通过（样例只读聚合范围） |

**合计 16 份**：T01 五份（S3/S4/S5/S7 各一份 + 双层评审），T02–T12 十一合一份。

---

## 二、当前分支已集中放置的汇总文档

这几份不在任何任务分支上，只在当前工作区（本地未提交），需要从一处查看完整证据链时先看它们：

| 文档 | 作用 |
| --- | --- |
| `acceptance-matrix.md` | 12 条 PR 的 AC 逐条验收对照、门禁汇总、问题处置 |
| `merge-order-and-conflict-checklist.md` | 推荐合并顺序、SessionStore 冲突解法、远端/本地 SHA 差异 |
| `s7-push-pr-summary.md` | 12 条 PR 的 S7（push + 开 PR）事实汇总，补齐 T02–T12 的 S7 记录缺口 |
| `review-records-index.md`（本文件） | 16 份评审记录的分布索引 |
| `pr-33-review.md` | 本汇总文档 PR 自身的双层评审记录（按 S8 口径补齐） |

---

## 三、证据链完整性检查

| 流程步骤 | 覆盖情况 |
| --- | --- |
| S1 切分支 | 12/12 有记录（各 `t0X-s3-s8.md` S1 行 + 合并清单） |
| S2 下发指令 | 12/12 有记录（`t0X-s3-s8.md` S2 行；T01 指令定稿在工作日志） |
| S3 生成测试 | 12/12 有记录（T01 有独立 `t01-s3-test-generation.md`） |
| S4 人工确认 | 12/12 有记录（T01 独立文件；T02–T12 如实标注"授权代执行未逐条核对"） |
| S5 实现 | 12/12 有记录（`t0X-s3-s8.md` S5 行；T01 独立 `t01-s5-implementation.md`） |
| S6 跑测 | 12/12 有记录（T01 记在 `t01-s5-implementation.md`，未单列） |
| S7 push + PR | **12/12 已补齐**（`s7-push-pr-summary.md`；此前 T02–T12 无落点） |
| S8 双层评审 | 12/12 有记录（`pr-21.md` + 11 份 `t0X-s3-s8.md`） |

> 本次查漏补缺前的缺口：T02–T12 的 S7 无评审记录、远端/本地 SHA 差异未记录、16 份评审记录无统一索引。三项均已补齐。
