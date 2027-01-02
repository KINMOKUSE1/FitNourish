# 教练查询学员记录与回复反馈

## 从反馈查到训练记录

以下均省略 `/api/v1`。路径里的 ID 用对应的实际值替换。

| 界面问题 | 已有能力 | 设计约束 |
| --- | --- | --- |
| 哪条反馈？ | `GET /conversations`，必要时 `GET /conversations/{conversationId}` | 区分 `kind`、`workoutLogId`、`mealLogId`、`recordRemoved`。私聊未必有关联记录 |
| 原话是什么？ | `GET /conversations/{conversationId}/messages` | 按 `afterSeq`、`limit` 分页，列表的最后一条消息不一定就是最初的问题 |
| 当时练了什么？ | `GET /workouts/{workoutId}`，用会话的 `workoutLogId` 取记录 | 对照 `exercises[].targetSets` 和 `sets`，按 `setNo` 配对。无目标时只展示实绩，未记录不用 0 填充 |
| 从训练详情主动发起讨论？ | 确认可讨论后，`POST /conversations` 传 `workoutLogId`，创建或取回会话 | 已有会话 ID 时直接读。避免为渲染列表逐条发起写操作 |
| 看到了哪里？ | `PUT /conversations/{conversationId}/read` 传 `lastSeq` | 只推进实际看到的位置。已读、已回复、已解决含义不同 |
| 能否回复？ | 查看 `writable`，再 `POST /conversations/{conversationId}/messages`，传 `clientMessageId`、`body` | 同一次发送超时重试沿用原 ID 和内容。若权限已变，以服务端响应为准 |

来源为 [OpenAPI 的请求、响应与必需请求头](../../backend/openapi.json)、[会话路由及重试处理](../../backend/app/messages/router.py)、[访问检查](../../backend/app/messages/service.py)。上述写请求还需 `X-FitNourish-Request`。这是交互核对表，未列出完整 HTTP 报文。

## 查询单个学员的资料、安排与实绩

表内 `S` 代表 `/api/v1/students/{studentId}`，所有示例均为 GET。按[现有页面职责](../information-architecture.md)筛选需要的内容，无需在首屏请求全部接口。

| 用户会问 | 数据来源 | 前端需要做的判断 |
| --- | --- | --- |
| 我正在看谁，哪些资料还缺？ | `S/profile` 的 `basic.displayName`、`completion`、`readiness`、`warnings` | 姓名可为空。指导关系列表提供 ID，不能假设它也给了学员姓名 |
| 今天安排了什么，实际做了什么？ | `S/calendar?from=日期&to=日期` 的 `items`、`actualWorkouts`、`actualNutrition` | 按日期和计划项关联，区分无安排、尚未记录和额外记录 |
| 具体吃了多少？ | `S/nutrition-days/{day}` 的 `targets`、`actual`、`difference`、`missingMealIds`、`confirmed` | 记录不全时标明覆盖程度，按需展开餐次 |
| 近期执行得怎样？ | `S/progress?days=7` 或 `30`，包含 `period`、`training`、`nutrition` | 近 7 天与本周不同。区分已结束日期和今天，缺分母时不显示为 0% |
| 现在执行哪份计划？ | `S/plan-versions`，必要时读 `/api/v1/plan-versions/{versionId}` | 训练、饮食分别核对生效区间，注意分页，最新发布不一定今天生效 |
| 目标和体重趋势呢？ | `S/goals` 的 `current`、`summary` 和 `S/measurements?metric=weight_kg` | 缺目标、基线或最近值时说明缺什么。趋势需要按测量时间排列 |
| 这个动作以前也这样吗？ | `S/workouts?exerciseId=…` 和训练详情 | 先筛同一动作再比较组次，整体训练完成率无法回答这个问题 |

字段见 [OpenAPI](../../backend/openapi.json)，权限逻辑见[学员访问检查](../../backend/app/student_access.py)。这些查询可传 `relationshipId` 校验当前指导关系。遇到关系变更应刷新上下文，避免继续展示旧关系下的私密内容。

**两个查询限制**

1. 单个学员的完整反馈队列。当前 `GET /conversations` 只有 `limit`、`cursor`，返回当前用户有权限的会话。只过滤第一页就写「林然暂无消息」可能出错。若确认需要完整队列，再评估按学员筛选的查询。关系通知 `/notifications` 与记录反馈分开。
2. 精确的待办数量。未读数描述阅读位置。即使最后发言人是学员，内容也可能只是「谢谢」。若希望跨设备记住处理结果，先约定谁能标记完成、何时重开，再设计状态和接口。

证据见[会话查询](../../backend/app/messages/router.py)、[收件箱](../../backend/app/messages/inbox.py)和 [OpenAPI](../../backend/openapi.json)。当前没有汇总单个学员概览数据的接口。多个 GET 能组合出页面，是否新增聚合取决于实际请求成本与业务语义。

## 附录 · 当前分支接口索引

核对基线为 `codex/restart-spec-47` 的 `acf44dd`。从[后端应用入口](../../backend/app/main.py)导入 `app`，比较 `app.openapi()` 与[已导出契约](../../backend/openapi.json)，两者一致。共 78 个不同路径，按方法和路径计 102 项操作，含管理和健康检查。分组为方便查阅所做的整理。仅核对契约与相关实现，未连接数据库逐项调用，也未测试外部 AI 服务。

下表共用前缀 `/api/v1`。一行列出同一路径支持的全部方法，操作权限因角色、资源和关系不同而异。

### 账户、会话、账号管理与健康检查（9）

| 方法 | 路径 |
| --- | --- |
| POST | `/accounts` |
| POST | `/sessions` |
| GET | `/me` |
| PUT | `/me/password` |
| DELETE | `/sessions/current` |
| GET | `/admin/accounts` |
| PATCH | `/admin/accounts/{account_id}/status` |
| POST | `/admin/accounts/{account_id}/password-reset` |
| GET | `/health` |

### AI 计划建议与阶段复盘（8）

| 方法 | 路径 |
| --- | --- |
| POST | `/drafts/{draftId}/ai-previews` |
| POST | `/ai-previews/{previewId}/generate` |
| GET | `/ai-reviews/{reviewId}` |
| POST | `/ai-reviews/{reviewId}/decision` |
| POST | `/students/{studentId}/stage-previews` |
| POST | `/stage-reviews/{reviewId}/generate` |
| GET | `/stage-reviews/{reviewId}` |
| POST | `/stage-reviews/{reviewId}/drafts` |

### 头像与教练资料（7）

| 方法 | 路径 |
| --- | --- |
| GET | `/accounts/{accountId}/avatar` |
| PUT · DELETE | `/me/avatar` |
| GET | `/avatars/{avatarId}/content` |
| POST | `/invitations/avatar` |
| GET · PUT | `/me/coach-profile` |

### 邀请、指导关系与关系通知（10）

| 方法 | 路径 |
| --- | --- |
| POST · GET | `/invitations` |
| POST | `/invitations/preview` |
| POST | `/invitations/accept` |
| GET | `/relationships` |
| DELETE | `/invitations/{invitationId}` |
| POST | `/relationships/{relationshipId}/end` |
| GET | `/notifications` |
| PUT | `/notifications/{notificationId}/read` |
| GET | `/admin/relationships` |

### 学员档案、建议与教练私注（8）

| 方法 | 路径 |
| --- | --- |
| GET · PATCH | `/me/profile` |
| GET | `/students/{studentId}/profile` |
| GET · PUT | `/relationships/{relationshipId}/private-note` |
| POST · GET | `/students/{studentId}/profile-suggestions` |
| GET | `/me/profile-suggestions` |

### 执行进展、体测与目标（6）

| 方法 | 路径 |
| --- | --- |
| GET | `/students/{studentId}/progress` |
| POST · GET | `/students/{studentId}/measurements` |
| PATCH | `/measurements/{measurementId}` |
| POST · GET | `/students/{studentId}/goals` |

### 进度照片与授权（6）

| 方法 | 路径 |
| --- | --- |
| POST · GET | `/students/{studentId}/photos` |
| PUT · DELETE | `/photos/{photoId}/grants/{relationshipId}` |
| DELETE | `/photos/{photoId}` |
| GET | `/photos/{photoId}/content` |

### 动作库与食物库（10）

| 方法 | 路径 |
| --- | --- |
| POST · GET | `/admin/library/exercises` |
| PUT | `/admin/library/exercises/{exerciseId}` |
| GET | `/library/exercises` |
| GET | `/library/exercises/{exerciseId}/versions` |
| POST · GET | `/admin/library/foods` |
| PUT | `/admin/library/foods/{foodId}` |
| GET | `/library/foods` |
| GET | `/library/foods/{foodId}/versions` |

### 计划草稿、模板、交付、版本与日历（19）

| 方法 | 路径 |
| --- | --- |
| POST | `/drafts/{draftId}/nutrition-days/copy` |
| POST · GET | `/students/{studentId}/drafts` |
| POST | `/drafts/{draftId}/from-template` |
| GET · PUT · DELETE | `/drafts/{draftId}` |
| POST | `/plan-versions/{versionId}/copy` |
| POST | `/plan-versions/{versionId}/withdraw` |
| POST · GET | `/workout-templates` |
| GET · PUT · DELETE | `/workout-templates/{templateId}` |
| POST | `/drafts/{draftId}/preview` |
| POST | `/drafts/{draftId}/deliver` |
| GET | `/plan-versions/{versionId}` |
| GET | `/students/{studentId}/plan-versions` |
| GET | `/students/{studentId}/calendar` |

### 训练记录与组次（7）

| 方法 | 路径 |
| --- | --- |
| POST | `/workouts` |
| DELETE · GET | `/workouts/{workoutId}` |
| DELETE · PUT | `/workouts/{workoutId}/exercises/{exerciseOrder}/sets/{setNo}` |
| PATCH | `/workouts/{workoutId}/status` |
| GET | `/students/{studentId}/workouts` |

### 饮食记录与当日确认（6）

| 方法 | 路径 |
| --- | --- |
| GET | `/students/{studentId}/meals` |
| PUT · DELETE · GET | `/meals/{mealId}` |
| PUT | `/me/nutrition-days/{day}/confirmation` |
| GET | `/students/{studentId}/nutrition-days/{day}` |

### 私信与记录反馈（6）

| 方法 | 路径 |
| --- | --- |
| POST · GET | `/conversations` |
| GET | `/conversations/{conversationId}` |
| GET · POST | `/conversations/{conversationId}/messages` |
| PUT | `/conversations/{conversationId}/read` |
