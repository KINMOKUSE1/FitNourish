# MVP1 前端补丁清单（Patch List）

> 范围：只改 `src/main/resources/static/`、`tests/frontend/`、`docs/week11/` 与根目录 `FRONTEND-RESULT.md`。
> 未改后端、`pom.xml`、`spec/`、`context.md`；未安装 Maven；未 push/merge。待验证不写成已完成。

## 1. 已落地补丁

| 编号 | 补丁 | 证据 | 状态 |
| --- | --- | --- | --- |
| F-01 | 三角色导航与路由守卫：入口按 `ROUTES[].roles` 过滤，路由层再 `canAccess` | `js/nav.js:18-45`；`js/app.js:127` | 已完成，自动化覆盖 |
| F-02 | 401 清会话、清 hash、回登录；退出无论后端成功与否清本地会话 | `js/api.js:44-46`；`js/app.js:179`、`:252-263` | 已完成，自动化覆盖 |
| F-03 | API 统一 Bearer 与错误体：非 2xx 抛 `ApiError`，不伪造成功；登录/退出跳过全局 401 | `js/api.js:17-72` | 已完成 |
| F-04 | 九模块静态页：学员、教练、管理员按角色渲染；数据来自 API | `js/views/student.js`、`coach.js`、`admin.js` | 已完成，样例数据冒烟通过 |
| F-05 | AI 草稿显式标识且不可直接发布：`ai-stub` 禁用发布，`adopt-as-manual` 后才可发布 | `views/coach.js:197-198`、`:346`；`js/format.js:88-91` | 已完成，自动化覆盖 |
| F-06 | 契约字段适配：`threads`、`feedbacks[]`、`mealText`、`weight.change`、`completionMessage` | `js/format.js:31`；`views/shared.js:162`；`views/student.js:354-363` | 已完成 |
| F-07 | 管理员建立关系页；教练端输入关系编号结束关系 | `views/admin.js:129-148`；`views/coach.js` 的 `mountStudents` | 已完成，编号依赖人工输入 |
| F-08 | 登录页演示账号快捷填入（来自契约，不自动登录） | `index.html:50-55`；`js/app.js` 的 `bindLogin` | 已完成 |
| F-09 | 前端测试：AC-01 浏览器测试 + 单元测试 + 九模块冒烟 | `tests/frontend/*.test.mjs` | 13 通过 / 0 失败 |
| F-10 | 真实后端联调脚本：同源代理 + 关键闭环检查 | `tests/frontend/real-backend.e2e.mjs` | 10/10 成功（已收到，2026-12-09） |

## 2. 需要后端/契约补丁的事项

| 编号 | 级别 | 问题 | 建议 | 状态 |
| --- | --- | --- | --- | --- |
| P-01 | 高 | 教练学员列表 `:167-172` 无 `relationshipId`，结束接口 `:164` 却要关系编号 | 列表增加 `relationshipId`，或提供关系对象/列表 | 待后端契约确认 |
| P-02 | 中 | 只有 `POST /api/admin/relationships`，无管理员关系列表 | 增加 `GET /api/admin/relationships` | 待契约确认 |
| P-03 | 高 | Spec `module-04:54`、`module-05:54` 允许 AI 草稿直接发布，与契约 `:66` 的 `adopt-as-manual` 冲突 | AC 区分“已转人工/人工草稿”，或新增“AI 模拟直接发布被拒”AC | 待规格负责人确认 |
| P-04 | 高 | Spec `mvp1-scope.md:78`、`module-02:28` 写管理员“不参与”，契约 `:70` 让管理员建立关系 | 在 M02/范围文档记录“管理员建立 + 教练结束”的演示假设 | 待规格确认；UI 已标注“最小演示假设” |
| P-05 | 高 | 静态资源合并进后端 classpath 后的 `GET /` 未验证 | 合并后在 Spring Boot 直接访问验证 | 代理方式已验证，classpath 待验证 |
| P-06 | 高 | 真实 AI 未接入（契约 `:369`） | 完成安全/费用评审后再接入；当前只演示 `ai-stub` | 待后端/评审 |
| P-07 | 中 | publish/adopt 无完整 200 响应样例 | 契约补 `source`、`status`、`confirmedBy/confirmedAt` 样例 | 待契约补充 |
| P-08 | 低 | M03 “五个字段”与计划对象 `items[]` 层级不清 | 明确“计划层日期 + 条目层四字段” | 待规格确认 |
| P-09 | 中 | 前端只自动验证 AC-01-01/02，九模块其余 AC 未逐条 E2E | 每模块至少一条正常/异常/权限 AC 纳入统一 E2E | 待联调阶段扩展 |

## 3. 已规避的实现风险

1. 不把学员 `id` 当关系编号；已移除该回退（`views/coach.js`）。
2. 不把转人工后的 `realGeneration:false` 继续当 `ai-stub`；`format.js` 优先看 `source=manual`。
3. 登录 401 不触发“会话失效”全局提示；`api.js` 的 `skipUnauthorized` 已区分。
4. 不用 `text` 读取餐食；`views/shared.js` 优先 `mealText`。
5. 不只隐藏入口；`app.js` 的路由层已二次 `canAccess`。

## 4. 明确不做

- 不新增角色、业务模块、依赖或外部服务。
- 不把模拟 AI 描述为真实生成。
- 不把前端替身测试写成真实后端验收。
- 不虚构外组评审、签字或 Issue/PR 编号。
- 不修改后端源码、`pom.xml`、`spec/` 或 `context.md`。
