# MVP1 Spec 坏点清单（前端实现阶段）

> 证据口径：只引用本仓库真实存在的 Spec 与 `../FitNourish-backend/BACKEND-CONTRACT.md`（2026-12-09 版）；行号以当前工作树文件为准。
> 本文不包含任何外组验收署名，也不把“建议修改”写成“已由他方确认”。未执行的验证一律标注“待验证”。

## 1. 结论摘要

| 编号 | 级别 | 坏点 | 对前端的影响 | 当前处置 |
| --- | --- | --- | --- | --- |
| BP-01 | 高 | M04/M05 的 AC 允许“AI 草稿直接修改后发布”，契约要求 `ai-stub` 先 `adopt-as-manual` | 直接点“发布”会被 409 拒绝；界面必须多一步“转为人工编辑” | 前端按契约实现，Spec 待补丁 |
| BP-02 | 高 | M02 角色矩阵写管理员“不参与”，契约却让管理员建立关系 | 管理员端出现“指导关系”入口，需明确这是演示规则而非规格变更 | 前端已标注“最小演示假设” |
| BP-03 | 高 | 契约的教练学员列表不含 `relationshipId`，但结束关系接口需要关系编号 | 教练无法从列表直接结束关系，只能手工输入编号 | 前端提供编号输入并标注契约缺口 |
| BP-04 | 中 | M03 “查询结果的五个字段”与契约“计划对象 + items 数组”不是同一层级 | 自动化断言需要按契约对象取值，不能按五个平铺字段取值 | 前端按契约渲染 |
| BP-05 | 中 | M01 只写了学员登录后的导航，教练/管理员导航需从范围矩阵推断 | AC-01-01 的自动化只覆盖学员；前端测试扩展为三角色 | 已扩展测试，Spec 未改 |
| BP-06 | 低 | M06 AC 要求记录保存“要求组数/完成组数”，契约请求只让学员传 `completedSets` | 前端仍展示要求组数，但不把它放进请求体 | 按契约请求 |
| BP-07 | 低 | M07 历史交流的响应字段在 Spec 中未固定，契约用 `threads[].feedbacks[]` | 前端需按契约适配，否则会把回复显示为空 | 已适配 |
| BP-08 | 低 | M08 只规定“数据不足”，契约新增 `completionMessage`/`weight.message` | 前端优先展示后端口径文案 | 已适配 |

## 2. 逐项证据

### BP-01 AI 草稿发布步骤冲突（高）

- Spec：`spec/module-04-ai-workout-builder.md:54` 的 AC-04-05 给定 `D-001` 为 AI 生成草稿，When 为“修改组数后点击确认并发布”，Then 为 `published`。`spec/module-05-nutrition.md:54` 的 AC-05-05 同理。
- 契约：`../FitNourish-backend/BACKEND-CONTRACT.md:66` 明确 `source=ai-stub` 发布返回 409，必须先 `adopt-as-manual`；`:221` 与 `:252` 再次写明。
- 影响：如果前端照 AC 文案只提供“发布”，演示会失败；如果照契约提供“转为人工编辑”，则 AC-04-05/AC-05-05 的字面步骤不成立。
- 前端处置：`src/main/resources/static/js/views/coach.js:193-198` 对 `ai-stub` 显示模拟横幅、禁用直接发布，并提供 `adopt-manual`；`:346`、`:436` 处理转人工后再发布。
- 建议补丁：在 AC-04-05/AC-05-05 的 Given 中区分“AI 草稿已转人工”或“人工草稿”，或新增一条“AI 模拟草稿必须先转人工”的 AC。状态：待规格负责人确认，**未修改原 Spec**。

### BP-02 管理员建立关系与角色矩阵冲突（高）

- Spec：`spec/mvp1-scope.md:78` 的 M02 行写管理员“不参与（仅 M09 的账号层面）”；`spec/module-02-profile-and-relationship.md:28` 写管理员“无（账号层面操作在 M09）”。
- 契约：`BACKEND-CONTRACT.md:70` 把“管理员建立关系 + 负责教练结束关系”作为最小演示假设，并声明“规格中的建立方式待确认未被变更”。
- 影响：管理员端的“指导关系”入口不是规格新增角色能力，而是契约为了 AC 可执行而增加的演示路径。
- 前端处置：`src/main/resources/static/js/nav.js:30` 增加管理员 `relationships` 入口；`src/main/resources/static/js/views/admin.js` 的 `mountRelationships` 明确写“演示采用管理员建立关系、负责教练结束关系”。
- 建议补丁：在 M02 待确认项或 mvp1-scope 中记录该演示假设，避免读者把 UI 入口误认为规格已改。状态：待规格负责人确认。

### BP-03 教练无法从列表获得关系编号（高）

- Spec：`spec/module-02-profile-and-relationship.md:61` 的 AC-02-06 要求教练结束关系，但未规定关系编号从哪里获得。
- 契约：`BACKEND-CONTRACT.md:167-172` 的 `GET /api/relationships/coach/me/students` 只返回 `{id,username,displayName}`，**不含 relationshipId**；`:164-165` 的结束接口却是 `POST /api/relationships/{id}/end`。
- 影响：前端无法从列表自动构造结束请求。代码若把学员 `id` 当关系编号，会调用 `/api/relationships/T-001/end` 并得到 404。
- 前端处置：不伪造编号。`src/main/resources/static/js/views/coach.js` 的“我的学员”页提供“结束指导关系 · 关系编号”输入框，并提示编号来自管理员建立关系时的响应；列表若未来返回 `relationshipId` 则显示行内按钮。
- 建议补丁：给教练学员列表增加 `relationshipId`，或增加关系列表接口。状态：待后端契约负责人确认。

### BP-04 “五个字段”的层级不清（中）

- Spec：`spec/module-03-fitness-training.md:37` 要求“查询结果的五个字段与填入值一致”，五个字段来自 AC 的日期、动作、组数、次数、建议重量。
- 契约：`BACKEND-CONTRACT.md:188-205` 的计划对象把 `trainingDate` 放在计划层，动作四项放在 `items[]`。
- 影响：测试与前端不能按平铺对象读取五个字段；需要按计划对象和条目取值。
- 前端处置：`src/main/resources/static/js/views/shared.js` 的 `itemsTable` 与 `planMeta` 按契约层级渲染。
- 建议补丁：Spec 明确“计划层训练日期 + 条目层四字段”。状态：低优先级，待规格确认。

### BP-05 三角色导航的 AC 覆盖不足（中）

- Spec：`spec/module-01-account-and-permission.md:34-37` 的 AC-01-01 只描述 T-001 学员登录后的入口；教练与管理员的入口只在 `spec/mvp1-scope.md:77-85` 的角色矩阵中出现。
- 影响：若只按 AC-01-01 字面验收，无法判定教练/管理员是否“只见对应入口”。
- 前端处置：`tests/frontend/ac.e2e.test.mjs:43` 的浏览器测试依次登录三种角色，断言各自导航白名单与禁用入口；`tests/frontend/nav.test.mjs` 另做纯逻辑校验。
- 建议补丁：把 AC-01-01 扩展为三角色，或新增 AC-01-01a/b。状态：待规格负责人确认。

### BP-06 训练记录的“要求组数”来源（低）

- Spec：`spec/module-06-execution-record.md:38` 要求记录以结构化字段保存“要求组数 3、完成组数 2”。
- 契约：`BACKEND-CONTRACT.md:280` 的请求为 `{planId,completedSets,feeling,recordDate?}`，并注明 requiredSets 由服务端按计划条目汇总；响应 `:264` 包含 requiredSets。
- 影响：前端不应把 requiredSets 放进请求体，但仍需在表单与列表展示服务端计算值。
- 前端处置：`src/main/resources/static/js/views/student.js` 的训练记录请求只发送 `planId/completedSets/feeling`；要求组数由所选计划条目汇总展示。
- 状态：实现已对齐契约，Spec 无需改动；记录在此避免后续误传字段。

### BP-07 反馈历史字段未在 Spec 固定（低）

- Spec：`spec/module-07-communication-feedback.md:43` 的 AC-07-03 只要求“每条交流显示关联记录、提问、反馈与时间”，未规定响应结构。
- 契约：`BACKEND-CONTRACT.md:305-306` 使用 `{threads:[...]}`；提问对象 `:294-301` 的回复在 `feedbacks[]`，不是单个 `reply` 字段。
- 前端处置：`src/main/resources/static/js/format.js` 的 `extractList` 支持 `threads`；`src/main/resources/static/js/views/shared.js` 的 `feedbackCard` 读取最后一条 `feedbacks[].content`。
- 状态：已按契约适配，Spec 可后续补充响应示例。

### BP-08 进度文案口径（低）

- Spec：`spec/module-08-progress-view.md:56` 的 AC-08-06 要求显示“暂无执行记录”/“数据不足”。
- 契约：`BACKEND-CONTRACT.md:324-330` 除状态字段外还返回 `completionMessage` 与 `weight.message`。
- 前端处置：`src/main/resources/static/js/views/student.js` 的 `renderProgress` 优先显示后端文案，缺失时才使用本地兜底文案。
- 状态：已对齐，避免前端重算或改写口径。

## 3. 不属于“坏点”但需记住的边界

1. `context.md` 写“本周不写业务代码”是上一阶段约束；本次用户已明确进入前端实现阶段，故新增静态前端不构成范围扩张。
2. 真实 AI 未接入（`BACKEND-CONTRACT.md:369`）；前端只展示模拟标识，不把替身说成真实生成。
3. 本文没有外组评审、签字或验收结论；所有“待确认”均为本地证据判断。
