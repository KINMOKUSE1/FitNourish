# T01–T12 S7 汇总记录：push 与开 PR

- 生成日期：2026-12-02（查漏补缺时补齐）
- 补齐原因：T02–T12 的 11 份 `t0X-s3-s8.md` 只写了 S1–S6 与 S8，**S7（push + 开 PR）没有落到任何评审记录里**；T01 有独立的 `t01-s7-push-pr.md`。本表把 12 条 PR 的 S7 事实集中记录，避免过程分评分项缺证据。
- 数据来源：GitHub REST API（`GET /repos/KINMOKUSE1/FitNourish/pulls/{n}`，逐条实查 2026-12-02）+ 本地 `git rev-parse` + `git ls-tree`。
- 口径：只记录已发生的执行事实，不含人工裁决；看板与 reviewer 状态如实标注为未执行。
- **状态更新（2026-12-02 23:10）**：下表"远端 head SHA / SHA 一致"列是 **force push 之前**的快照。用户授权后已用 `--force-with-lease` 把 7 条差异分支的本地历史推到远端，13 条 PR 的 head SHA 现全部与本地一致、全部 open；这 7 条 PR 的 commits 从 8 变为 1。推送前的 SHA 保留为历史记录，不再代表当前远端状态。

---

## 一、12 条 PR 的 S7 执行事实

| 任务 | Issue | PR | 分支 | 推送通道 | PR commits | PR files | 远端 head SHA | 本地 head SHA | SHA 一致 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| T01 | #9 | [#21](https://github.com/KINMOKUSE1/FitNourish/pull/21) | `feature/issue-9-login-session` | git push | 4 | 16 | `a87a35f37` | `a87a35f37` | ✅ |
| T02 | #10 | [#22](https://github.com/KINMOKUSE1/FitNourish/pull/22) | `feature/issue-10-admin-accounts-catalog` | git push | 1 | 8 | `11490f959` | `11490f959` | ✅ |
| T03 | #11 | [#23](https://github.com/KINMOKUSE1/FitNourish/pull/23) | `feature/issue-11-profiles` | git push | 1 | 8 | `e79baca85` | `e79baca85` | ✅ |
| T04 | #12 | [#24](https://github.com/KINMOKUSE1/FitNourish/pull/24) | `feature/issue-12-coaching-relationship` | **API 逐文件上传** | 8 | 8 | `dc948c218` | `89546e408` | ❌ |
| T05 | #13 | [#25](https://github.com/KINMOKUSE1/FitNourish/pull/25) | `feature/issue-13-ai-training-draft` | git push | 1 | 8 | `9003c33b9` | `9003c33b9` | ✅ |
| T06 | #14 | [#26](https://github.com/KINMOKUSE1/FitNourish/pull/26) | `feature/issue-14-training-draft-publish` | git push | 1 | 8 | `b5e0056d8` | `b5e0056d8` | ✅ |
| T07 | #15 | [#27](https://github.com/KINMOKUSE1/FitNourish/pull/27) | `feature/issue-15-published-training-query` | **API 逐文件上传** | 8 | 8 | `a348c26bb` | `c6254e6e8` | ❌ |
| T08 | #16 | [#28](https://github.com/KINMOKUSE1/FitNourish/pull/28) | `feature/issue-16-manual-nutrition-publish` | **API 逐文件上传** | 8 | 8 | `160e13ad2` | `85a7b1b22` | ❌ |
| T09 | #17 | [#29](https://github.com/KINMOKUSE1/FitNourish/pull/29) | `feature/issue-17-ai-nutrition-draft` | **API 逐文件上传** | 8 | 8 | `f10a1d1a8` | `2a1e8967c` | ❌ |
| T10 | #18 | [#30](https://github.com/KINMOKUSE1/FitNourish/pull/30) | `feature/issue-18-execution-records` | **API 逐文件上传** | 8 | 8 | `1386d3382` | `47b0393ce` | ❌ |
| T11 | #19 | [#31](https://github.com/KINMOKUSE1/FitNourish/pull/31) | `feature/issue-19-record-feedback` | **API 逐文件上传** | 8 | 8 | `952c0c05e` | `51048284c` | ❌ |
| T12 | #20 | [#32](https://github.com/KINMOKUSE1/FitNourish/pull/32) | `feature/issue-20-progress-view` | **API 逐文件上传** | 8 | 8 | `d0aa282a3` | `9d8709fb7` | ❌ |

**状态**：12 条 PR 全部 `open`，0 条合并进 `main`。

---

## 二、为什么有 7 条 PR 的 SHA 不一致

T04 与 T07–T12 共 7 条分支，因 git 端点 502 / connection reset，改用 GitHub REST API 逐文件上传（`PUT /repos/{owner}/{repo}/contents/{path}`）建分支。这带来两个可观察差异：

1. **远端 commit 数 = 8**：API 每上传一个文件产生一个 commit；本地是 1 个整合提交。文件内容相同，历史轨迹不同。
2. **远端 head SHA ≠ 本地 head SHA**：逐文件 API 产生的 commit 对象不同。已对 T04/T07–T12 逐文件比对 blob——**34 个文件中只有 4 个骨架文件 blob 不同**（`pom.xml`、`FitNourishApplication.java`、`SecurityConfig.java`、`SessionStore.java`），原因是 API 上传保留 CRLF 换行、本地提交为 LF；逐行文本比对后**内容一致**。

> 对合并的影响：合并清单的冲突分析基于本地分支 blob hash，文本语义不受换行影响；但如果在 GitHub 网页端直接 merge，得到的是 CRLF 版本的文件。建议统一由本地 git 合并，并在合并前确认 `SessionStore.usernameOf()` 只有一份。

---

## 三、S7 中未执行的动作（如实记录）

| 动作 | 状态 | 原因 |
| --- | --- | --- |
| 看板卡片入列（Backlog → This Week → Review） | ❌ 未执行 | 账号 `yuforever88` 对 Projects #3 为 READ 权限，`addProjectV2ItemById` 返回 FORBIDDEN |
| 指派 reviewer | ❌ 未执行 | S7 只创建 PR；S8 评审由 Agent 起草、用户授权批量裁决，未走 GitHub reviewer 指派流程 |
| PR 合并进 main | ❌ 未执行 | 等待评审者批准；12 条全部 open |

---

## 四、每步评审记录的 S7 覆盖情况（查漏补缺结果）

| 记录 | S1 | S2 | S3 | S4 | S5 | S6 | S7 | S8 |
| --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| `pr-21.md` + T01 S3/S4/S5/S7 四份 | ✓ | ✓* | ✓ | ✓ | ✓ | ✓* | ✓ | ✓ |
| `t02-s3-s8.md` ～ `t12-s3-s8.md`（11 份） | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | **本表补齐** | ✓ |

\* T01 的 S2 指令定稿记在 `.workbuddy/memory/2026-12-02.md`；S6 跑测记在 `t01-s5-implementation.md`，未单列 S6 文件。

> 结论：补齐本表后，T01–T12 每条 PR 的 S1–S8 均有可追溯记录，无流程步骤缺证。
