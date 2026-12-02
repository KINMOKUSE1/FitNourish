# T01–T12 合并顺序与冲突处理清单

- 生成日期：2026-12-02（T07–T12 完成后更新为 12 条完整版）
- 依据：本地实测（临时分支模拟 merge）+ 各分支评审记录 + 各分支文件 blob 对比
- 前提：`main` 停在 `b70c011`，12 条 PR（#21–#32）全部 open，**未合入任何一条**
- 适用范围：课程第 10 周 12 条 PR 的收尾合并

> 冲突结论经两层验证：T01–T06 阶段已在临时分支真实执行 6 次 `git merge` 记录冲突；T07–T12 阶段用 blob hash 比对确认 6 条新分支的 `SessionStore` 完全相同。临时分支已删除，原分支已恢复，未改动任何任务分支。

---

## 一、先看三个硬事实

| 事实 | 数据 | 影响 |
| --- | --- | --- |
| 骨架三件套 12 分支完全相同 | `pom.xml` / `FitNourishApplication.java` / `SecurityConfig.java` 的 blob hash 全分支一致 | **不冲突**，合并后保留一份即可 |
| `SessionStore` 有 5 个版本 | 无 `usernameOf`：`a42e857`（T01/T02/T05）；带旧注释 `usernameOf`：T03=`f610e9f`、T04=`279b810`、T06=`318669`；带通用注释 `usernameOf`：`c92c2c5e`（T07/T08/T09/T10/T11/T12 六条完全相同） | **只有 T03/T04/T06 相互冲突**；T07–T12 六条之间不冲突 |
| `.gitignore` 只有 T01 改过 | 加了 `target/` 和 `.workbuddy/` 忽略；其余分支未动 | **不冲突**，随第一条合并带入即可 |
| ~~7 条 PR 的远端 head SHA 与本地分支不同~~ | ~~T04 / T07–T12 用 API 逐文件上传，远端 8 commits（CRLF），本地 1 commit（LF）~~ | **已消解（2026-12-02 23:10）**：force push 后 13 条 PR head SHA 全部与本地一致，见第八节历史记录 |

**结论**：唯一需要人工处理的冲突是 `SessionStore.java` 的 `usernameOf()`，集中在 **T03/T04/T06** 三条老分支。T07–T12 用的是通用注释版本，彼此一致，不产生冲突。

---

## 二、推荐合并顺序

顺序原则：**T01 打底 → 无 `usernameOf` 的 T02/T05 → 三条冲突分支 T03/T04/T06（首个解决后其余同法）→ T07–T12（共享同一版本，顺畅合入）**。每条合并后立即跑全量测试，绿灯才继续下一条。

| 序 | 任务 | PR | 分支 | 实测冲突 | 处理动作 |
| --- | --- | --- | --- | --- | --- |
| 1 | T01 登录鉴权 | #21 | `feature/issue-9-login-session` | 无 | 打底。带入骨架三件套 + `.gitignore` + `SessionStore` 基础版 + auth 模块 |
| 2 | T02 管理员账号 | #22 | `feature/issue-10-admin-accounts-catalog` | 无 | 直接合 |
| 3 | T05 AI 训练草稿 | #25 | `feature/issue-13-ai-training-draft` | 无 | 直接合（提前，避开冲突序列） |
| 4 | T03 档案 | #23 | `feature/issue-11-profiles` | **`SessionStore` add/add** | 首次冲突：保留 `usernameOf()`，注释改通用版（见第三节） |
| 5 | T04 指导关系 | #24 | `feature/issue-12-coaching-relationship` | **`SessionStore` add/add** | 同上；已是通用版则保留，不重复添加 |
| 6 | T06 训练发布 | #26 | `feature/issue-14-training-draft-publish` | **`SessionStore` add/add** | 同上 |
| 7 | T07 训练版本查询 | #27 | `feature/issue-15-published-training-query` | 无（通用版一致） | 直接合；带入 planquery 模块 |
| 8 | T08 人工饮食发布 | #28 | `feature/issue-16-manual-nutrition-publish` | 无 | 直接合；带入 nutrition 模块 |
| 9 | T09 AI 饮食草稿 | #29 | `feature/issue-17-ai-nutrition-draft` | 无 | 直接合；带入 ainutrition 模块 |
| 10 | T10 执行记录 | #30 | `feature/issue-18-execution-records` | 无 | 直接合；带入 record 模块 |
| 11 | T11 提问反馈 | #31 | `feature/issue-19-record-feedback` | 无 | 直接合；带入 feedback 模块 |
| 12 | T12 进度视图 | #32 | `feature/issue-20-progress-view` | 无 | 直接合；带入 progress 模块 |

> 如果坚持按 Issue 号顺序（T03→T04→T05→T06→T07…）也可行，冲突数量不变，只是 T05 排在第 5 位。

### ⚠ T01 打底会带入 4 个非代码文件（评审者须提前知悉）

第二节表格里 T01 只写了"骨架三件套 + `.gitignore` + SessionStore + auth 模块"，但 T01 分支相对 `main` 还改了以下 **4 个非代码文件**。合并 PR #21 时它们会一并进入 `main`，属于决策级变更，不是普通实现细节：

| 文件 | 改动 | 影响 |
| --- | --- | --- |
| `adr/001-technology-stack.md` | 状态 **Proposed → Accepted**，定案方案 B（Vue 3 + Spring Boot + MySQL + DeepSeek），新增第 6.2 节遗留探针 | 这是**开工门禁 S2 的解除动作**；当前 `main` 上 ADR 仍是 Proposed，合并 #21 后才变 Accepted |
| `context.md` | 第 8/12 节同步方案 B，变更记录加 2026-12-02 条目 | 与 ADR 状态保持一致 |
| `agent-rules.md` | 第 2/7 节改为"第 10 周起可写业务代码" | 执行口径从"第 9 周不写代码"切换 |
| `tests/T01-auth-acceptance-tests.md` | S3 测试规格（4 用例映射 AC-01-01/02） | `tests/` 目录唯一一份测试规格文档（T02–T12 直接写 JUnit 类，未另写规格 md） |

**评审提示**：这 4 个文件此前只在 T01 分支可见，评审者若只看 `main` 会看到 ADR 仍为 Proposed，与文档汇总里"方案 B 已定案"的口径不一致。该不一致在合并 #21 后自然消解；在合并前请勿据 `main` 的 ADR 状态判断 S2 门禁未过。

---

## 三、冲突处理细则：`SessionStore.java`

### 冲突长什么样

T03/T04/T06 三条分支在文件末尾各自追加了同一个方法，仅注释里的任务编号不同：

```java
// T03: /** T03 起需要：返回会话所属账号；会话无效返回 null。 */
// T04: /** T04 起需要：返回会话所属账号；会话无效返回 null。 */
// T06: /** T06 起需要：返回会话所属账号；会话无效返回 null。 */
public String usernameOf(String token) {
    if (token == null) return null;
    Session s = sessions.get(token);
    return s == null ? null : s.username;
}
```

### 正确解法（一次解决，后续同法）

第 4 步合并 T03 冲突时，把注释改成**不带任务编号的通用描述**（恰好与 T07–T12 已用的版本一致）：

```java
    /** 返回会话所属账号；会话无效返回 null。 */
    public String usernameOf(String token) {
        if (token == null) {
            return null;
        }
        Session s = sessions.get(token);
        return s == null ? null : s.username;
    }
```

T04、T06 冲突时用同样方式处理。**解决后文件里只能有一个 `usernameOf()` 方法**——重复定义会导致编译失败。T07–T12 合入时因为 blob 已是这个通用版，不会再冲突。

### 解决后必做的检查

```bash
# 确认 usernameOf 只出现一次（预期输出：1）
grep -c 'public String usernameOf' src/main/java/com/fitnourish/auth/SessionStore.java
```

---

## 四、每条合并后的验证动作

每合一条 PR，在 main 上执行 `mvn -B test`。12 条全部合完后，12 个测试类共 **33 个用例**应全绿：

| 模块 | 测试类 | 用例数 |
| --- | --- | --- |
| auth | `AuthAcceptanceTest` | 3 |
| admin | `AdminAccountsTest` | 3 |
| profile | `ProfileTest` | 2 |
| relationship | `RelationshipTest` | 3 |
| aidraft | `AiTrainingDraftTest` | 3 |
| plan | `TrainingPublishTest` | 3 |
| planquery | `PublishedPlanTest` | 3 |
| nutrition | `ManualNutritionTest` | 3 |
| ainutrition | `AiNutritionDraftTest` | 3 |
| record | `ExecutionRecordTest` | 2 |
| feedback | `FeedbackTest` | 2 |
| progress | `ProgressTest` | 3 |

**注意**：各分支的测试只在自己的骨架上跑过。合并后是 12 条 PR 第一次在同一工程里联合编译，若出现问题，优先检查 `usernameOf()` 是否重复、包路径是否一致。

---

## 五、合并不能解除的四项门禁

合并只解决代码集成，**不解除任何探针门禁**。以下四项在合并后依然标记为阻塞：

| 门禁 | 涉及任务 | 合并后的状态 |
| --- | --- | --- |
| 关系规则未定 | T03 / T04 | 只做读取契约，真实建立/结束流程仍阻塞 |
| S01 AI 契约 | T05 / T09 | 替身样例仍非真实 AI 验收 |
| S04 契约联调 | T05 / T09 | 同上 |
| S03 发布与版本 | T06 / T08 / T10 / T12 | 并发双写、修订冲突、回滚仍阻塞 |

---

## 六、收尾待办

1. **看板欠账**：12 张工单（#9–#20）一张都没入看板；`yuforever88` 对项目看板是 READ 权限，写入 FORBIDDEN。需管理员授权或代操作。
2. ~~**PR #24 的 8 个 commits**~~：~~因 git 协议 502 改用 API 逐文件上传所致；T07–T12 同样通过 API 推送~~。**已消解（23:10 force push）**：这 7 条 PR 的 commits 现为 1，与本地整合提交一致；推送前的远端/本地 SHA、commit 数作为历史记录见 `s7-push-pr-summary.md` 与第八节。
3. **演示级技术债**：内存存储、硬编码凭据、`permitAll()`、预置样例数据、固定时间值——全部不得作为生产基础，见各 PR 评审记录。
4. **Java 版本偏差**：ADR 方案 B 写 Java 21，本机只有 Java 17，`pom.xml` 用 17 并已标注。
5. **Surefire 偶发抖动**：T09 出现过两次 `Tests run: 0` / MojoExecutionException，完整重跑稳定通过；合并后测试需以完整重跑结果为准。

---

## 七、合并操作命令模板

```bash
D=/path/to/FitNourish
git -C "$D" checkout main

# 按顺序逐条合并
git -C "$D" merge --no-ff --no-edit feature/issue-9-login-session
mvn -B -f "$D/pom.xml" test

# 遇到 SessionStore 冲突时：编辑只保留一个通用版 usernameOf()
git -C "$D" add src/main/java/com/fitnourish/auth/SessionStore.java
git -C "$D" commit -m "merge: 解决 SessionStore usernameOf 冲突"
```

> 本清单只整理方案，**没有执行任何合并**。12 条 PR 仍全部 open，等待评审者批准。

---

## 八、远端与本地分支的 SHA 差异（历史记录，2026-12-02 已消解）

> **状态更新（2026-12-02 23:10）**：用户授权 force push 后，7 条差异分支已全部用 `--force-with-lease` 同步本地历史，**13 条 PR 的 head SHA 现均与本地分支一致，全部 open**。本章保留为历史记录；下表的"差异"是推送前的事实，不再是当前状态。第八节开头的硬事实表与收尾待办中的差异行同样按历史理解。

### 推送前的事实（已消解）

实测 GitHub REST API 的 12 条 PR head SHA 与本地同名分支 SHA，7 条不一致：

| 任务 | PR | 远端 head | 本地 head | PR commits |
| --- | --- | --- | --- | --- |
| T04 | #24 | `dc948c218` | `89546e408` | 8 |
| T07 | #27 | `a348c26bb` | `c6254e6e8` | 8 |
| T08 | #28 | `160e13ad2` | `85a7b1b22` | 8 |
| T09 | #29 | `f10a1d1a8` | `2a1e8967c` | 8 |
| T10 | #30 | `1386d3382` | `47b0393ce` | 8 |
| T11 | #31 | `952c0c05e` | `51048284c` | 8 |
| T12 | #32 | `d0aa282a3` | `9d8709fb7` | 8 |

其余 5 条（#21/#22/#23/#25/#26，均为 git push）SHA 完全一致。

### 成因

7 条分支因 git 端点 502，改用 REST API 逐文件上传建分支。每上传一个文件产生一个 commit（故 PR 显示 8 commits），本地则是 1 个整合提交，commit 对象不同 → head SHA 不同。

### 内容一致性验证

对 7 条分支逐文件比对远端与本地 blob：每条 34 个文件中只有 4 个骨架文件（`pom.xml`、`FitNourishApplication.java`、`SecurityConfig.java`、`SessionStore.java`）的 blob 不同。逐个做 CRLF→LF 归一 + strip 后**文本完全一致**，差异仅来自 API 上传保留的 CRLF 换行。业务模块文件（各任务自己的 Store/Controller/Test）blob 全部相同。

### 对合并的影响与建议

1. **冲突判定不受影响**：本清单第一/三节基于本地 blob 比对，换行差异不改变语义；`SessionStore.usernameOf()` 的 add/add 冲突仍只发生在 T03/T04/T06。
2. **合并入口建议走本地 git**：第七节的命令模板在本地分支上 merge，得到 LF 版本文件；若在 GitHub 网页端点 Merge，得到的是 CRLF 版本。两者功能等价，但混用会让后续 diff 噪音变大。
3. **合并前检查**：无论从哪端合并，都执行第三节的 `grep -c 'public String usernameOf'` 确认只保留一份方法。

### 已执行的同步（2026-12-02 23:10）

- 用户明确授权"把本地 git 历史同步到远端，force push 那 8 条"。
- 先备份 8 条远端分支 SHA；实测发现文档分支 `docs/week10-review-summary` 已因 API 逐文件上传与本地一致（同为 `484a3f62c`），实际需推 7 条业务分支。
- git 通道恢复，用 `git push --force-with-lease=<ref>:<备份 SHA>` 逐条推送（先 T04 试点验证 PR 仍 open，再推其余 6 条），全部成功。
- 推送后全量验证 13 条 PR：**head SHA 与本地分支 100% 一致，state 全部 open**；7 条分支 PR commits 从 8 变 1，files 保持 8；文档分支 PR #33 为 2 commits / 5 files。
- 回滚信息：推送前 SHA 备份在 `C:\Users\85737\AppData\Local\Temp\pre-force-push-sha.json`（临时目录，非仓库文件）。

> 完整逐条数据见 `docs/review/s7-push-pr-summary.md` 第一节。
