# AI 幻觉与假设纠正日志（前端 MVP1）

> 口径：只记录会改变实现或验收的假设；证据来自本工作树源码、`spec/` 与 `../FitNourish-backend/BACKEND-CONTRACT.md`。不把推断写成实测结果，不写外组署名。

## 1. 关键纠正

| 编号 | 原假设（可能幻觉） | 证据 | 处置 | 状态 |
| --- | --- | --- | --- | --- |
| H-01 | token 存 `localStorage` 即可 | 契约 `:360` 建议内存或 sessionStorage | 改用 `sessionStorage`，`js/app.js:9`、`js/session.js:1` | 已修正 |
| H-02 | 教练学员列表的 `id` 可当关系编号结束关系 | 契约 `:167-172` 列表无 `relationshipId`；`:164` 结束接口要关系编号 | 移除回退，改为手工输入关系编号，`views/coach.js` 的 `mountStudents` | 已修正，契约仍缺口 |
| H-03 | 餐食记录显示字段叫 `text` | 契约 `:264` 使用 `mealText` | `views/shared.js:162` 优先读 `mealText`，兼容旧字段 | 已修正 |
| H-04 | 反馈历史每条只有一个 `reply` | 契约 `:295-306` 为 `threads[].feedbacks[]` | `format.js:31` 支持 `threads`；`views/shared.js` 的 `feedbackCard` 取最后一条 | 已修正 |
| H-05 | 进度体重是平铺的 `weightChange` | 契约 `:326` 为 `weight:{start,end,change,message}` | `views/student.js:354-363` 读嵌套字段 | 已修正 |
| H-06 | `realGeneration:false` 转人工后仍判为 AI 草稿 | 契约 `:66` 转人工后 `source=manual` | `format.js:88-91` 对 `source=manual` 返回 false | 已修正 |
| H-11 | 登录失败 401 也触发“会话失效”全局跳转 | 登录是匿名请求，401 只是凭据错误 | `js/api.js:44-46` 的 `skipUnauthorized` 区分登录/退出 | 已修正 |
| H-14 | AI 生成成功可描述为真实生成 | 契约 `:369` 真实 AI 未接入；Spec AC-04-09 要求显式模拟 | UI 统一“AI 模拟数据”，发布禁用，不写“真实生成成功” | 已遵守 |
| H-15 | 可以替其他小组写验收意见 | 无外部验收记录 | 全部文档只写本地证据，不出现外组署名 | 已遵守 |
| H-18 | 教练可以结束任意关系 | 契约 `:164` 只允许负责教练 | UI 提示服务端会再次校验；前端不把按钮当授权 | 已遵守 |

## 2. 仍待确认的兼容假设

- **H-08 发布响应**：契约只规定 200，未给完整响应样例。前端优先用响应对象，缺字段时保留本地草稿并提示，不虚构发布内容。
- **H-09 学员计划详情**：契约未写外层键，`bindPlanDetail` 同时接受直接对象与 `{plan}`。
- **H-16 转人工后的 `source`**：以 2xx 更新本地状态；若响应仍带 `realGeneration:false`，用 `source` 覆盖判断。
- **关系编号缺口**：列表不返回 `relationshipId`，教练只能手工输入。属契约缺口，前端不自行拼接编号。

## 3. 真实联调与未验证

- 真实后端联调：**10/10 项成功（已收到）**；仓库脚本 `tests/frontend/real-backend.e2e.mjs` 含 16 个检查点，本轮未重跑。
- 覆盖：登录与学员导航、档案、已发布计划、进度 67%、训练记录、学员提问、退出后旧 token 401、教练负责学员、AI 草稿转人工、训练/饮食发布、教练回复、管理员入口、学员端回流、演示数据重置。
- 前端契约替身测试：**13 通过 / 0 失败**（`node --test tests/frontend/*.test.mjs`，2026-12-09）。
- **未验证**：静态资源合并后 Spring Boot 直接 `GET /`；真实 AI；并发/回滚；发布/转人工完整响应样例；九模块全量 AC 逐条验收。

## 4. 关键代码证据

- 401 清会话：`js/api.js:44-46`；`js/app.js:179`。
- 退出清本地会话：`js/app.js:252-263`。
- 路由二次校验：`js/app.js:127`；`js/nav.js:18-45`。
- AI 模拟不可直接发布：`views/coach.js:197-198`、`:346`；`js/format.js:88-91`。
- 进度字段口径：`views/student.js:354-363`，不在浏览器重算。

## 5. 本日志不包含

- 不包含 API Key、密码、token 或真实学员隐私。
- 不包含外组评审意见或签字。
- 不把模拟 AI、样例数据或前端替身测试描述为真实环境验收。
