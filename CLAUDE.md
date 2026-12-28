# FitNourish Agent 协作规则与黑名单（MVP2 增量）

> 依据：第 13 周课件 P10 / P11 / P16；来源：`docs/week11/ai-hallucination-log.md`（H-01～H-18）、`docs/week11/spec-badpoints.md`（BP-01～BP-08）、`docs/week11/mvp1-patch-list.md`。
> 与 `agent-rules.md` 并行：本文件只列**禁止项 / 防漂移规则**，不重复 PR 模板与基础评审流程（见第 10 周）。

## 1. 幻觉黑名单（禁止项）

| 编号 | 禁止行为 | 正确口径 |
| --- | --- | --- |
| H-01 | 把会话 token 存 `localStorage` | 用内存或 `sessionStorage` |
| H-02 | 把学员 `id` 当指导关系编号 | 使用 `relationshipId`；列表缺字段时不得伪造，按 P-01 契约补丁处理 |
| H-03 | 用 `text` 读餐食内容 | 用 `mealText`，兼容旧字段 |
| H-04 | 把反馈历史当作单条 `reply` | 按 `threads[].feedbacks[]` 读取 |
| H-05 | 把进度体重当平铺 `weightChange` | 读 `weight:{start,end,change,message}` |
| H-06 | 转人工后仍按 `realGeneration:false` 判 AI 草稿 | 以 `source=manual` 为准 |
| H-11 | 登录 401 触发"会话失效"全局跳转 | 登录是匿名请求，401 仅凭据错误 |
| H-14 | 把 AI 模拟输出写成"真实生成成功" | 一律标注"AI 模拟数据"；真实 AI 暂缓 |
| H-15 | 替其他小组写验收意见或签名 | 只写本地证据，不出现外组署名 |
| H-18 | 认为教练可结束任意指导关系 | 仅负责教练可结束，服务端二次校验 |

## 2. 上下文防漂移规则（第 14 周 P9）

- **窗口大 ≠ 不漂移**：靠"喂得准、边界清、会话短、人工核"。
- `.cursorignore` 忽略备份、日志、`coverage`、`target/`、`data/`、归档文件。
- **目录级限定**：每任务下发时写明允许修改的文件 / 目录白名单，白名单外的 MVP1 受保护文件默认只读。
- **任务级新会话**：每任务新开会话，重新 `@ spec/mvp2-scope.md`、`@ CLAUDE.md`、`@ plans/mvp2-plan.md` 与当前分支，不靠聊天记忆。
- 提示词模板四件套：AC / Spec、CLAUDE.md、T11 迁移前提、目录白名单；详见 `docs/review/mvp2-context-rules.md`。

## 3. MVP2 禁止项

1. 禁止跳过 T11 迁移直接改旧表或让 Agent 加三模块业务代码。
2. 禁止 T11 未过 MVP1 回归门禁就启动 T12 / T15 / T17。
3. 禁止未定幂等键 / spike 结论就硬写 T14 / T17 / T19。
4. 禁止改变 MVP1 既有成功路径的状态码、字段名与权限判定（接口向后兼容）。
5. 禁止把跨模块 PR 无回归证据提交人工合并；回归证据 = 命令 + 结果 + AC 对照，不是"跑过了"。
6. 禁止把"待填写 / 待核实 / 未执行"写成验收通过；禁止虚构评审、签字、Issue 或 PR 编号。
