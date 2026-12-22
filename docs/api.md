# HTTP 接口设计

**接口设计 · 2026-12-20**　已确认[架构决策](architecture.md#已确认的架构决策)中的 UUID、游标分页、修订号与事务、契约维护方式。以下字段和示例用于设计评审。所有路径相对同源 `/api/v1`。#48–#61 的账号、管理员维护、指导关系、档案、测量、阶段目标、公共库、草稿模板、交付变更、实绩、反馈与进度接口以 [FastAPI 导出的 OpenAPI](../backend/openapi.json) 为机器契约来源；另已实现 #62 照片、#63 AI草稿、#64阶段复盘及#67头像接口，其余接口仍为待实现的设计草案。

- [OpenAPI 核心契约](openapi-core.yaml)覆盖 18 个操作，给出字段、类型、鉴权、请求头、响应与错误。表中以 **★** 标明。没有星号的操作仅确定资源、行为和责任，详细载荷留在相应任务实施前评审。
- 前端按 [OpenAPI 3.1](https://spec.openapis.org/oas/v3.1.0.html) 的 operationId 和公开字段消费接口。正式实现后以 FastAPI 导出物为唯一机器契约，逐项对照本草案再退役，避免两处独立维护。领域规则见[系统架构](architecture.md)和[数据库约束](database.md)。
- 状态标识和 URL 不约束页面导航。下表中的编号为 [GitHub 开发任务](https://github.com/KINMOKUSE1/FitNourish/issues/47)与验收标准的对应关系。

## 已实现的测量与公共库接口

测量使用 `GET/POST /students/{studentId}/measurements`、`PATCH /measurements/{measurementId}`，阶段使用 `GET/POST /students/{studentId}/goals`。学员本人维护，当前教练只读；预期关系可经查询参数传递。阶段新建需幂等键并显式提供所见 `expectedCurrentId`（初次为空）。

动作和食物分别使用 `/library/exercises`、`/library/foods` 供新选择（仅启用项），`/{id}/versions` 查看不可变历史。管理员在 `/admin/library/exercises` 和 `/admin/library/foods` 列表／新增、`/{id}` PUT 保存新版本，编辑需修订号。客户端创建时传 `Idempotency-Key`。具体字段、错误、分页和操作 ID 均以导出契约为准。下方未实现路径保留设计草案身份，详见 [实施记录](implementation/52-54-foundations.md)。


## 已实现的计划编排、交付与变更

草稿使用 `kind` 判别训练／营养内容；允许缺项保存，所有读写均限原作者及当前指导关系。模板为教练私人资源，`POST /drafts/{draftId}/from-template` 按值复制；`POST /drafts/{draftId}/nutrition-days/copy` 复制营养日并拒绝覆盖已有日期。草稿、模板创建及复制允许 `Idempotency-Key`，浏览器均传稳定键。编辑和丢弃带所见修订号。

`POST /drafts/{draftId}/preview` 检查对应档案缺项、已知风险处理说明、资源、日期和重叠区间；有效预览保留 10 分钟。`deliver` 必传幂等键及 previewId／draftRevision，确认时重新计算全部依据。返回不可变的训练或营养版本；周历查询 `from`、`to` 最多 93 天，当前无 kind 筛选参数。错误与精度以生成契约为准；负重最多两位、每日营养目标最多四位小数。详见 [实施记录](implementation/55-56-plans.md)。

`POST /plan-versions/{versionId}/copy` 按 startsOn 平移原版本内容，生成独立私人草稿。预览可传 replaceVersionId，返回截断任务，确认时验证原窗口及当日占用。`POST /plan-versions/{versionId}/withdraw` 要求 confirm、停止日期、所见 expectedEffectiveFrom／expectedEffectiveTo 及幂等键；停止未来窗口，保留原版本和实际值。新版本较短或撤回不恢复旧安排。已交付版本额外返回可空 effectiveFrom／effectiveTo 表示当前保留的有效范围。共 79 个运行时操作，详见 [#59 实施记录](implementation/59-plan-lifecycle.md)。

## 已实现的训练与饮食记录

`POST /workouts` 支持计划 slotId 与自主动作列表两种输入。逐组 PUT／DELETE 使用整次记录 revision 和幂等键，状态 PATCH 区分完整、部分、跳过及继续；未提供 notes 时保留原备注。历史按 performedOn、创建时间和稳定标识降序，使用不透明游标。同动作上次表现只引用实际值。

`PUT /meals/{mealId}` 以客户端固定 UUID 整餐覆盖，必传 revision 和幂等键。DELETE 清除实绩并保留恢复标识；按餐读取使用不可变食物版本。`GET /students/{studentId}/nutrition-days/{day}` 返回目标、缺失餐次、实际值、差值和确认依据，`PUT /me/nutrition-days/{day}/confirmation` 要求所见 basis 一致。编辑或删除会使确认失效；无计划仍能记录，不虚构目标。

日历的安排 actual 无记录时为 null，明确未进食为零；actualWorkouts 和 actualNutrition 另按实际日期列出自主及计划记录。当前教练能读历史实绩，原关系结束后旧教练失权，新教练不能看到旧计划目标、标题或关联。以上及照片等已实现操作统一以导出契约为准，详见 [#57–#58 实施记录](implementation/57-58-records.md)。

## 已实现的进度与实际历史

`GET /students/{studentId}/progress?days=7|30` 返回包含今天的区间、已结束日训练与营养统计、今天及每日明细。北京时间业务日期由服务端决定；无分母时比率为空。训练的计划完成与实际组量分开，营养按确认完整且正目标计算90%—110%达标，保留未舍入精度。

`GET /students/{studentId}/meals` 及已有 workouts 使用实际日期降序游标；workouts 可传 exerciseId 筛选含指定稳定动作标识的训练。旧教练失权，新教练只见历史实绩，不含旧计划目标或分母。当前共88个公开操作，完整证据见 [#61 实施记录](implementation/61-progress.md)。

## 已实现的AI草稿审核

`POST /drafts/{draftId}/ai-previews` 接收所见draftRevision、允许使用的resourceVersionIds、instruction、riskReview及可选replaceVersionId，返回缺项／冲突和实际最小发送内容。有效预览保存10分钟。`POST /ai-previews/{previewId}/generate` 必须显式给出live／sample、fictional／authorized资料授权及幂等键。网络等待不占用数据库事务，同键重试返回原状态。

`GET /ai-reviews/{reviewId}` 返回独立保存的来源、供应商模型、用量、待审内容和最新冲突。`POST /ai-reviews/{reviewId}/decision` 拒绝保持原稿；采纳须提供所见草稿修订和明确的safetyConfirmed，再核对原输入与领域约束，只更新私人草稿。解绑后旧结果失权。截至#63共97个公开操作，详细证据见 [#63 实施记录](implementation/63-ai-drafts.md)。正式字段以导出契约为准。

## 已实现的可选头像

`GET /accounts/{accountId}/avatar` 经档案／关系权限读取头像元数据，无头像时各字段为空。`PUT /me/avatar` 使用multipart的file、expectedAvatarId和幂等键，替换后原标识停止读取；`DELETE /me/avatar` 传所见expectedAvatarId查询参数及幂等键清除。旧页面返回修订冲突，同键重试保留原意图。

`GET /avatars/{avatarId}/content` 返回经鉴权的WebP缩略图。已登录学员持有效邀请时用 `POST /invitations/avatar`，邀请码仅在请求体中；没有通用公开读取能力。头像不进入进度照片授权，不计档案完成度。本批完成后正式机器契约共93个操作，见 [#67 实施记录](implementation/67-avatars.md)。

## 已实现的照片接口

上传为 `POST /students/{studentId}/photos` 的 multipart 表单：file、takenOn、angle（front／side／back），必传幂等键；不信任扩展名或浏览器 MIME。列表支持游标与角度筛选，返回当前关系标识与每张照片的共享状态。`GET /photos/{photoId}/content?variant=original|thumbnail` 返回 WebP；original 为去除元数据并规范方向的完整分辨率副本，两种尺寸同等鉴权且 no-store。

按张共享用 `PUT /photos/{photoId}/grants/{relationshipId}`，必传幂等键；撤回用 DELETE，删除整张用 `DELETE /photos/{photoId}`。仅本人可写，管理员不可读写。已结束关系的授权无效，重连不得沿用。完整字段和错误以生成契约为准，详见 [#62 实施记录](implementation/62-photos.md)。

## 已实现的消息和记录反馈

`POST /conversations` 按 relationshipId 打开私聊，或按 workoutLogId／mealLogId 打开原关系的记录反馈，两类来源不能混选。重复打开同一上下文返回原会话。`GET /conversations` 按最近活动时间和稳定标识降序游标翻页，返回分别计算的未读和原记录定位信息。`GET /conversations/{conversationId}` 返回可见性与可发送状态。

消息 GET 使用 afterSeq／limit 增量获取，POST 使用 clientMessageId 去重；空白及超过4000字符的内容被拒绝，同标识不同意图冲突。`PUT /conversations/{conversationId}/read` 只推进该会话的 lastSeq，不允许越过现有消息。解绑后双方私聊只读，反馈仅学员可见，读取和写入均重新检查。

`DELETE /workouts/{workoutId}` 携带 revision、幂等键清除误录实际值，保留父记录及反馈占位；同安排重新开始复用原标识。饮食删除沿用相同占位规则。详情读取增加 canDiscuss，向新教练共享的旧记录为 false。本批消息契约详见 [#60 实施记录](implementation/60-messages.md)。

## 共同约定

| 主题 | 评审建议 |
| --- | --- |
| 身份 | 浏览器同源发送不透明 fn_session Cookie。HttpOnly、SameSite=Lax，HTTPS 使用 Secure。remember 只决定持久性，服务端仍检查过期、撤销与账号状态。临时凭据只能查看当前身份、改密和退出 |
| 写请求 | 同源策略，校验可信 Origin，要求自定义头 X-FitNourish-Request 取值 web，默认不开放凭据跨域。该头不是身份凭证。敏感输入包括密码、Cookie、邀请原文和模型资料，均不得写入日志 |
| 数据 | JSON 使用 camelCase。UUID 以字符串表示，时间点用带时区的 ISO 8601，纯日期用 YYYY-MM-DD。数值带明确单位，不把 null、零和未记录合并 |
| 幂等 | 接受邀请、交付、开始训练、保存组和整餐带 Idempotency-Key。相同身份、操作、键及相同内容返回同一资源，不重复执行。换目标或载荷需换键。并发请求先确定唯一写入者，重放时仍需当前访问资格 |
| 修订 | 对已保存资源传入当前 revision。相同请求重试先识别原结果，再检查修订冲突。过期返回 409，由页面重新载入并保留待提交输入。首次整餐保存用 0。服务端成功后返回新修订号 |
| 翻页 | 列表接受 limit 与不透明 cursor，响应含 items 和可空 nextCursor。消息按会话序号 afterSeq 增量获取，重叠结果按消息标识去重。时间相同的记录以稳定标识排序 |
| 隐私 | 私人响应及照片使用 Cache-Control: no-store。管理员使用独立响应类型，不能从通用学员响应直接序列化整份档案。对照片、原记录、计划和 AI 输出每次核对对象归属 |
| 演进 | 字段含义、单位和枚举变更先审查调用方。向后兼容的新增响应字段允许客户端忽略，无法兼容的协议通过新版本并行迁移。无正文的 204 不解析为 JSON |

### 错误处理

| HTTP | 示例 code | 客户端动作 |
| --- | --- | --- |
| 400 | MALFORMED_REQUEST | 修正请求格式 |
| 401 | SESSION_EXPIRED | 清空当前身份缓存并回到登录，避免自动重复敏感写操作 |
| 403 | PASSWORD_CHANGE_REQUIRED、ROLE_FORBIDDEN | 进入改密页或提示角色不允许 |
| 404 | RESOURCE_NOT_FOUND | 对不存在或无权查看的私人资源给出相同提示 |
| 409 | RELATIONSHIP_CHANGED、PREVIEW_STALE、REVISION_CONFLICT、KEY_REUSED | 刷新当前范围，要求用户重新确认。不能静默改写对方的数据 |
| 422 | PROFILE_INCOMPLETE、INVALID_SET | 显示字段错误，保留其余输入 |
| 503 / 504 | MODEL_UNAVAILABLE、MODEL_TIMEOUT | 保留草稿并提供重试或手工路径。预制样例需显式选择 |

错误体统一为 code、message 和可选的 fields 字段错误列表。前端按 code 分支，不匹配提示文案。参考 [OWASP 会话管理](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)和[跨站请求防护](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)。

## 资源与任务

### 账号与关系

| 任务 | 方法及路径 | 输入与结果 |
| --- | --- | --- |
| [注册登录](https://github.com/KINMOKUSE1/FitNourish/issues/48) · AC-1 | ★ POST /accounts、★ POST /sessions、★ GET /me、★ DELETE /sessions/current、★ PUT /me/password | 注册只收教练或学员。登录返回身份并设置 Cookie，改密撤销会话。重复退出成功 |
| [账号维护](https://github.com/KINMOKUSE1/FitNourish/issues/49) · AC-2 | GET /admin/accounts、PATCH /admin/accounts/{id}/status、POST /admin/accounts/{id}/password-reset、GET /admin/relationships | 管理员查询账号与关系状态。禁用或重置令旧会话失效，临时凭据仅在生成时返回 |
| [邀请与关系](https://github.com/KINMOKUSE1/FitNourish/issues/50) · AC-1、3、4 | ★ POST /invitations、★ DELETE /invitations/{invitationId}、★ POST /invitations/preview、★ POST /invitations/accept、★ POST /relationships/{relationshipId}/end | 预览和确认分别调用。受邀学员登录后查看教练介绍，确认原关系标识，接受结果返回新关系。关系结束须确认 |
| 指导列表 | GET /relationships、GET /notifications、PUT /notifications/{id}/read | 返回当前身份可见的关系摘要与通知，不返回教练私人备注 |
| [档案引导](https://github.com/KINMOKUSE1/FitNourish/issues/51) · AC-5 | GET、PATCH /me/profile，GET /students/{id}/profile，GET、PUT /relationships/{id}/private-note | 本人维护对应角色资料。返回两类缺项与完成度。教练对学员只读，建议通过消息发送，备注只回给作者。教练介绍编辑随邀请入口提供 |
| 档案建议 · #51 | POST、GET /students/{id}/profile-suggestions，GET /me/profile-suggestions | 建议独立于档案；POST 以 Idempotency-Key 去重，带 expectedRelationshipId。学员见本人历史，教练仅见当前关系。GET 档案与建议可带 relationshipId 拒绝旧页面上下文 |
| [测量与目标](https://github.com/KINMOKUSE1/FitNourish/issues/52) · AC-6 | GET、POST /students/{id}/measurements，PATCH /measurements/{id}，GET、POST /students/{id}/goals | 本人写，现任教练读授权视图。补录按测量时间排序，目标保留初始基线 |

### 从公共库到交付

| 任务 | 方法及路径 | 输入与结果 |
| --- | --- | --- |
| [动作](https://github.com/KINMOKUSE1/FitNourish/issues/53)与[食物](https://github.com/KINMOKUSE1/FitNourish/issues/54) · AC-7、8 | GET /library/exercises 与 /library/foods；管理员在 /admin/library 下 GET、POST 列表及 PUT /{id}；GET /library/{kind}/{id}/versions | 登录用户搜索筛选，管理员新增、修订、停用。返回稳定 id 与具体 versionId，旧引用保留原版本 |
| [训练编排](https://github.com/KINMOKUSE1/FitNourish/issues/55) · AC-5、7、9 | GET、POST /workout-templates，GET、PUT、DELETE /workout-templates/{id} | 教练私有模板。复制为独立草稿，保留动作顺序和每组目标，拒绝新用停用项 |
| 训练与[营养编排](https://github.com/KINMOKUSE1/FitNourish/issues/56) · AC-5、10 | GET、POST /students/{id}/drafts，GET、PUT、DELETE /drafts/{id} | 以 kind 区分。训练含每日安排和组，营养含每日目标和计划餐次。允许缺项保存，草稿不向学员公开 |
| [版本交付](https://github.com/KINMOKUSE1/FitNourish/issues/59) · AC-4、6、11 | ★ POST /drafts/{draftId}/preview、★ POST /drafts/{draftId}/deliver，POST /plan-versions/{id}/withdraw | 从首次交付即使用预览与确认。变更时返回截断和删除的日期。撤回须重验版本，不能自动恢复老任务 |
| 学员查询 | GET /students/{id}/calendar、GET /students/{id}/plan-versions、GET /plan-versions/{id} | 日历按 from、to 和 kind 查询。返回安排、执行摘要和标识。学员可查交付历史，新教练不继承原计划访问权 |

### 记录与沟通

| 任务 | 方法及路径 | 输入与结果 |
| --- | --- | --- |
| [训练执行](https://github.com/KINMOKUSE1/FitNourish/issues/57) · AC-7、12、13 | ★ POST /workouts、★ PUT /workouts/{workoutId}/exercises/{exerciseOrder}/sets/{setNo}，GET /workouts/{id}，PATCH /workouts/{id}/status | 自主训练的 slotId 传 null。开始或续练后按动作位置和组序号保存，带修订号。完整、部分、跳过由实际有效组校验，漏练为查询结果 |
| [按餐记录](https://github.com/KINMOKUSE1/FitNourish/issues/58) · AC-8、14、15 | ★ PUT /meals/{mealId}，GET、DELETE /meals/{mealId}，GET /students/{id}/nutrition-days/{date}，PUT /me/nutrition-days/{date}/confirmation | 客户端固定 mealId，整餐覆盖。无安排时 mealSlotId 为空，未进食仅限计划餐次且清空明细。返回按版本计算的摄入值，更新当日完整度 |
| [沟通](https://github.com/KINMOKUSE1/FitNourish/issues/60) · AC-4、16 | GET、POST /conversations，GET /conversations/{conversationId}/messages，★ POST /conversations/{conversationId}/messages，PUT /conversations/{id}/read | 用关系和可选记录定位或建立会话。服务端核对原关系。发送时使用 clientMessageId，同一标识不同内容冲突。按会话推进已读序号 |
| [进度分析](https://github.com/KINMOKUSE1/FitNourish/issues/61) · AC-13、15 | GET /students/{id}/progress、GET /students/{id}/workouts、GET /students/{id}/meals | 进度查询接受 7 或 30 日窗口。返回分子、分母、缺项和今日状态。历史仅返回获准的实绩字段，可筛选动作 |
| [照片](https://github.com/KINMOKUSE1/FitNourish/issues/62) · AC-17、20 | GET、POST /students/{id}/photos，GET /photos/{id}/content，DELETE /photos/{id}，★ PUT、★ DELETE /photos/{photoId}/grants/{relationshipId} | 上传日期、角度和文件，读取按 variant 选择 original 或 thumbnail。每张授权和撤回独立处理，重新绑定不得复用旧权限 |

### 模型和集成

| 任务 | 方法及路径 | 输入与结果 |
| --- | --- | --- |
| [起草与修改](https://github.com/KINMOKUSE1/FitNourish/issues/63) · AC-5、18、19、22 | POST /drafts/{draftId}/ai-previews、POST /ai-previews/{previewId}/generate、GET /ai-reviews/{reviewId}、POST /ai-reviews/{reviewId}/decision | 预览字段、时间范围和模式后请求生成。返回 mode、依据、候选内容、警告和原修订号。超时不改变草稿 |
| [阶段复盘](https://github.com/KINMOKUSE1/FitNourish/issues/64) · AC-19、22 | POST /stage-reviews/{reviewId}/drafts | 仅在教练确认、关系与修订未变时接受差异或生成新草稿。不得执行交付。阶段总结附样本数、日期与缺项 |
| [集成验收](https://github.com/KINMOKUSE1/FitNourish/issues/65) · AC-20 至 AC-23 | 复用所有公开操作 | 用不同账号直接请求相同对象，检查不可见对象、撤权后缓存、真实模型与样例、重复提交和北京时间跨日。无绕过权限的演示专用接口 |

## 契约走查示例

下例均使用虚构标识。省略 Cookie 和通用写请求头。示例体可直接对照核心契约校验。

**换教练。** 先预览邀请，确认时回传看到的关系标识。若原关系已变化，返回 409，重新展示影响范围。首次建立关系时传 null，不允许省略该字段。

```json
{"code":"DEMO-SECOND-COACH","expectedRelationshipId":"00000000-0000-4000-8000-000000000001"}
```

**交付。** 有冲突的预览返回空 previewId。无冲突时标识绑定教练、学员、日期、草稿修订、关系和影响依据。服务端可短期存放预览结果，确认时仍需重新计算，不信任客户端传来的内容。

```json
{"previewId":"00000000-0000-4000-8000-000000000002","draftRevision":3}
```

**逐组保存。** 动作位置与组号都从 1 开始。手动重试保留同一幂等键。记录 40 kg × 10 后再录入以下一组，返回容量 760 kg。若表单已经落后，返回 409。

```json
{"exerciseVersionId":"00000000-0000-4000-8000-000000000003","revision":2,"mode":"weighted","kg":45,"reps":8}
```

**按餐纠错。** 原计划 200 g，实际记录 150 g。示例食物每百克 120 kcal，返回 180 kcal。改成 100 g 时保持 mealId，使用返回的新修订号并换幂等键，得到 120 kcal。

```json
{"revision":0,"mealSlotId":"00000000-0000-4000-8000-000000000004","name":"午餐","eatenOn":"2026-12-20","status":"recorded","items":[{"foodVersionId":"00000000-0000-4000-8000-000000000005","grams":150}]}
```

## 设计草案与实施契约

1. 逐组保存采用整次训练修订号。两个设备编辑不同组也会提示冲突，避免无声覆盖。
2. 整餐采用一次替换，减少部分保存造成的总量不一致；过期修订返回冲突，保留本机输入供重试。
3. 本文保留前期设计说明。已实施字段、大小和分页上限、会话期限以导出的`backend/openapi.json`及对应实施记录为准；AI预览10分钟过期，中断请求到期显示失败，不自动重发。


## 已实现的阶段复盘

`POST /students/{studentId}/stage-previews` 要求明确关系与7/30日，返回实际发送的统计、目标与缺失项。`POST /stage-reviews/{reviewId}/generate` 要求模式、数据授权及幂等键；`GET /stage-reviews/{reviewId}` 恢复状态、固定依据、真实／样例标记、模型与用量。结果的身份与关系元数据不属于模型输入。样本包含今天，历史比率不含今天。

`POST /stage-reviews/{reviewId}/drafts` 需要建议序号与明确审核确认，只创建带来源的私人空草稿；重复及并发返回同一份。冲突、未解决项、过期与统计变化阻止创建。后续必须补齐并走普通交付路径。字段以导出契约为准，见 [#64实施记录](implementation/64-stage-reviews.md)。

## 就绪检查

`GET /health`（完整路径`/api/v1/health`）实际执行数据库连接检查，成功200返回`{"status":"ok"}`，不可用返回安全503，不泄漏连接信息。当前导出契约共102个操作。
