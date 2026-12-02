# T01 S4 确认记录 — 人工确认测试对应 AC

> 阶段：第 10 周 S4（人工确认测试断言与 AC 对齐）
> 任务：T01 / Issue #9 — 三角色登录与会话鉴权
> 分支：`feature/issue-9-login-session`
> 记录时间：2026-12-02

## 1. 人工判定

**用户于 2026-12-02 直接判定 S4 通过。**

说明：按课件 S4 应由人工逐条核对测试断言是否来自 Spec 原文、是否被放宽。用户选择直接判定通过，未逐条核对。本记录如实反映该决定，不将其表述为已完成逐条人工核对。

## 2. 断言与 AC 对齐（Agent 自检，未经人工逐条确认）

| 测试用例 | Spec 来源 | 是否放宽 |
| --- | --- | --- |
| T01-AC01-01 | AC-01-01 Then 第 1 分句 | 否 |
| T01-AC01-02 | AC-01-01 Then 第 2、3 分句 | 否 |
| T01-AC01-03 | AC-01-03（边界保护，非本轮主验收） | 否 |
| T01-AC02-01 | AC-01-02 Then 第 1、2、3 分句 | 否 |

防放宽点：AC-01-02 断言为「未认证 + 拒绝 + 无数据」，未放宽为 HTTP 200 空列表。

## 3. 测试实际执行情况（与人工判定分开记录）

用户曾授权生成 Spring Boot 骨架并落地 JUnit。已生成：
- `pom.xml`（方案 B 依赖；Java 用本机 17，ADR 写 21，属已知偏差）
- `src/test/java/com/fitnourish/auth/AuthAcceptanceTest.java`（3 个 @Test 方法）

实际执行过一次 `mvn test`，结果来自 `target/surefire-reports/com.fitnourish.auth.AuthAcceptanceTest.txt`：

> Tests run: 1, Failures: 0, Errors: 1, Skipped: 0

错误为 `IllegalStateException: Unable to find a @SpringBootConfiguration` —— 因缺少应用主类（S5 实现阶段才生成），测试在上下文启动阶段失败，**尚未执行到任何断言**。

**结论：这是 RED（红灯）状态，但不是「断言失败」的红，而是「无法启动」的红。** 不得表述为"测试已验证 AC 未通过"或"测试已通过"。

## 4. Agent 说了什么 / 人决定了什么

- **Agent 产出**：测试规格、JUnit 测试类、pom.xml，以及"当前为红灯、因缺少主类无法启动"的事实。
- **人工决定**：S4 直接判定通过；此前的方案 A 技术栈定案、S3 由 Agent 生成测试、授权建骨架。
- **结论责任人**：用户（S4 判定）；后续 S8 评审仍需明确裁决人。

## 5. 未完成事项

- S5 实现代码（需生成应用主类与登录/会话实现，只改指定文件）。
- 实现后重跑 `mvn test`，验证测试由 RED 转 GREEN。
- Java 版本偏差（17 vs ADR 的 21）需在最终交付说明中标注。
