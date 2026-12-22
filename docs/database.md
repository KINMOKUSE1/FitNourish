# PostgreSQL 数据库设计

**数据模型设计 · 2026-12-20**　已确认[架构决策](architecture.md#已确认的架构决策)中的 UUID、JSONB 草稿与关系型正式记录、不可变计划版本与独立生效区间、修订号与事务。下文是逻辑模型和关键约束示例，字段与[接口清单](api.md)在实施前核对。#48–#60 已实现账号、关系、档案、历史测量、阶段目标、公共库、草稿模板、预览与两类交付安排。另实现 #62 的照片和授权表；训练和饮食实绩见下文，独立头像元数据及 AI 业务表仍为设计草案。实施细节及迁移见 [#52–#54 实施记录](implementation/52-54-foundations.md)。

## 建模约定

- 主要对象使用 UUID。事件时间点用 timestamptz，按 UTC 交换。训练日、餐次日期和计划起止日用 date，按北京时间划日。业务范围含首尾日，数据库以左闭右开的 daterange 存储。例如 1 月 1–31 日存为 [1 月 1 日, 2 月 1 日)。
- 表格省略通用主键 id 与创建时间。可编辑资源包含递增 revision，写入需匹配所见修订。计数为整数，重量、摄入量和营养值使用 numeric 定点，单位写在字段名中。先汇总再舍入。不得用零代替未知。
- 关联列默认有外键。涉及多表归属的引用用复合外键核对学员，父表提供对应唯一键。删除或停用公共资源不级联清除实绩。角色和资源访问由应用检查，数据库约束用于兜住跨请求的一致性。
- 可编辑草稿允许不完整，训练与营养分别用带版本标识的结构化 JSONB 保存。交付时校验并拆成可查询的安排。正文快照只读，进度统计从实际记录推导。

## 主要关系

```mermaid
erDiagram
    ACCOUNT ||--o{ SESSION : owns
    ACCOUNT ||--o{ INVITATION : issues
    INVITATION ||--o| COACHING_RELATIONSHIP : establishes
    ACCOUNT ||--o{ COACHING_RELATIONSHIP : student
    ACCOUNT ||--o{ COACHING_RELATIONSHIP : coach
    COACHING_RELATIONSHIP ||--o{ PLAN_DRAFT : scopes
    PLAN_DRAFT ||--o| PLAN_VERSION : publishes
    PLAN_VERSION ||--o| PLAN_WINDOW : applies
    PLAN_VERSION ||--o{ WORKOUT_SLOT : schedules
    PLAN_VERSION ||--o{ NUTRITION_DAY : targets
    NUTRITION_DAY ||--|{ MEAL_SLOT : includes
    WORKOUT_SLOT o|--o| WORKOUT_LOG : fulfills
    WORKOUT_LOG ||--o{ SET_LOG : contains
    MEAL_SLOT o|--o| MEAL_LOG : fulfills
    MEAL_LOG ||--o{ INTAKE_ITEM : contains
    FOOD_VERSION ||--o{ INTAKE_ITEM : values
    EXERCISE_VERSION ||--o{ SET_LOG : measures
    ACCOUNT ||--o{ MEASUREMENT : records
    ACCOUNT ||--o{ PROGRESS_PHOTO : owns
    PROGRESS_PHOTO ||--o{ PHOTO_GRANT : shares
    COACHING_RELATIONSHIP ||--o{ PHOTO_GRANT : receives
    COACHING_RELATIONSHIP ||--o{ MESSAGE : scopes
```

图中列出主干关系，具体表名和从属关系以下表为准。

## 账号、指导关系和档案

| 表 | 关键字段 | 规则与查询 |
| --- | --- | --- |
| accounts | email_key、role、password_hash、disabled_at、must_change_password | 规范邮箱唯一。角色固定。改密、重置或禁用撤销已有会话 |
| sessions | account_id、token_digest、expires_at、revoked_at、remember | 摘要唯一。按账号查找有效会话，过期和撤销独立判断 |
| invitations | coach_id、code_digest、expires_at、revoked_at、consumed_at | 码摘要唯一，消费前检查教练可用、未过期、未撤销且未被使用 |
| coaching_relationships | invitation_id、student_id、coach_id、started_at、ended_at、ended_by | invitation_id 唯一。每个学员最多一条未结束关系。教练与学员不可为同一账号 |
| coach_profiles | coach_id、display_name、introduction；其余资料字段随后续任务补充 | 每位教练一份。受邀者仅见公开介绍，自述资质不能显示为平台认证 |
| student_profiles | student_id、display_name、birth_date、sex、height_cm、primary_goal、target_weight_kg、goal_deadline、other_goals、training、diet、limitations、resume_step、revision | 每位学员一份。活动水平保存在 training，后三组为结构化 JSONB。按[档案字段表](https://github.com/KINMOKUSE1/FitNourish/issues/38)校验，缺项允许保存。可选头像由 [#67](https://github.com/KINMOKUSE1/FitNourish/issues/67) 接入 |
| coach_notes | relationship_id、author_id、body | 作者须为该段关系的教练。读取只允许作者，不能随学员转移 |
| profile_suggestions | relationship_id、body、step、created_at | 不改写档案；学员本人保留历史，教练只见当前关系建议。发送与通知及幂等回执同事务提交 |
| measurements | student_id、metric、value、measured_at | 指标包含体重 kg、体脂率 %、各位置围度 cm。按学员、指标、测量时间降序取最新，时间相同以修订规则纠错，补录不覆盖较新值 |
| goals | student_id、primary_goal、baseline_kg、target_kg、starts_on、deadline、other_goals、ended_at | 新阶段冻结基线，保留旧阶段。体重目标可空，起点等于目标时单独表示保持 |
| private_files（后续独立头像设计） | owner_id、storage_key、media_type、size_bytes、thumbnail_key、deleted_at | 底层位置唯一，不对外返回。头像与进度照片按各自用途鉴权 |
| photos（已实现） | student_id、relationship_id、taken_on、angle、width、height、deleted_at | 标明所属学员、拍摄日、角度及可空的上传时关系。同日期和角度仅一张未删除照片。文件由同一 UUID 派生私有位置，不存储用户文件名；早于关系开始日的补录不自动共享 |
| photo_grants | photo_id、relationship_id、granted_at、revoked_at | 核对同一学员。按照片与关系限定有效授权。撤销和关系结束任一成立即失效 |

## 公共资源与计划

| 表 | 关键字段 | 约束 |
| --- | --- | --- |
| library_items | kind、name_key、state_key、revision、enabled | 公共条目身份稳定。当前版本由条目加修订唯一定位；食物按规范化名称与状态唯一。停用不释放身份 |
| exercise_versions | item_id、number、name、body_part、equipment、measure_kind、instructions、is_demo、enabled | 关系型不可变版本，条目和版本号唯一。计量为负重次数、徒手次数、计时 |
| food_versions | item_id、number、name、category、state、unit、source、energy_kcal、protein_g、fat_g、carbohydrate_g、is_demo、enabled | 关系型不可变版本，条目和版本号唯一。营养值为每 100 g 的定点数，区分生、熟、即食；身份由 library_items.name_key 与 state_key 区分 |
| workout_templates | coach_id、name、content | 私人模板按值复制到草稿，不共享可变内容 |
| plan_drafts | relationship_id、kind、author_id、name、starts_on、ends_on、revision、content、discarded_at | 训练和营养分开。当前未实现来源版本复制；交付一次后不可改写 |
| delivery_previews | draft_id、effective_from、basis、expires_at | 预览期间不持锁，保存关系及变更依据。过期或依据改变后重新预览。原请求重试按交付回执处理 |
| plan_versions | draft_id、student_id、relationship_id、kind、published_at、original_start、original_end、profile_snapshot、content_snapshot | draft_id 唯一，版本只读，保留当时资料和内容。学员必须与关系匹配 |
| plan_windows | version_id、student_id、kind、effective_days | 版本最多一个现行或截断后的非空区间，复合外键继承版本学员和类别。完全撤回时移除区间，保留版本和事件 |
| plan_events | version_id、actor_id、action、previous_days、new_days、occurred_at | 记录交付、替换、撤回及因解绑停止，不用可变状态覆盖历史 |
| workout_slots | version_id、student_id、day、ordinal、title | 每个版本按日和序号唯一，支持同日多次训练 |
| prescribed_sets | slot_id、exercise_version_id、exercise_order、set_no、target_kg、target_reps、target_seconds、rest_seconds | 每个安排内按动作顺序和组号唯一。校验目标与动作类型相符 |
| nutrition_days | version_id、student_id、day、energy_kcal、protein_g、fat_g、carbohydrate_g | 同一版本同日唯一，目标非负。零目标不计算比率 |
| meal_slots、meal_items | nutrition_day_id、ordinal、name / meal_slot_id、food_version_id、grams | 前者定义餐次，后者定义各食物和计划克数。餐次序号按日唯一，克数为正 |

迁移 0013–0017 建立上述计划表及 `btree_gist` 扩展。正式版本与学员／关系、窗口与版本／类别均有复合外键；窗口排斥同学员同类重叠日期。已实现首次交付、替换、撤回和解绑截断；#59 复用窗口与事件，未新增表。当天占用查询原计划实绩，不因解绑或更换教练而清除。详见 [首次交付](implementation/55-56-plans.md) 与 [生命周期实施记录](implementation/59-plan-lifecycle.md)。

## 实绩、沟通和模型请求

| 表 | 关键字段 | 约束 |
| --- | --- | --- |
| workout_logs | student_id、relationship_id、slot_id、performed_on、status、started_at、ended_at | 关系与安排可空，自主记录不抵计划。非空 slot_id 唯一，按实际训练日统计。漏练从历史安排和缺失记录推导 |
| workout_exercises | workout_log_id、ordinal、exercise_version_id、expected_sets | 动作位置是组记录的父键，锁定不可变动作版本；同一动作可在一次训练出现多次 |
| set_logs | workout_log_id、exercise_order、set_no、kg、reps、seconds | 记录内按动作序号与组号唯一，经 workout_exercises 引用版本。负重记总外加 kg 和次数，徒手只记次数，计时只记秒数 |
| meal_logs | student_id、relationship_id、meal_slot_id、eaten_on、name、status | 计划外加餐无安排。非空 meal_slot_id 唯一。未记录无实绩，明确未进食不得有食物行 |
| intake_items | meal_log_id、food_version_id、grams | 克数大于零，从引用版本按每百克换算。纠错用同一条目，不重复累加 |
| nutrition_confirmations | student_id、day、confirmed_at | 同一学员同一天唯一。仅所有应记餐次已处理时可确认，编辑后重新检查 |
| feedback_threads | relationship_id、workout_log_id、meal_log_id | 两类记录恰选一种并核对原关系，每条记录最多一个反馈串。删除有反馈的误录后在实绩行标记 removed_at，清空明细并排除统计，保留占位。再次录入同一安排时复用原实绩行且不改变反馈归属 |
| conversations | relationship_id、feedback_thread_id | 每段关系一个私聊，反馈串单独成会话。分别以条件唯一索引和唯一外键约束 |
| messages、read_positions | conversation_id、sender_id、client_message_id、seq、body / conversation_id、reader_id、last_seq | 每会话序号唯一且单调。发送者和客户端消息标识共同去重。阅读位置按会话和读者分开，只前进 |
| notifications | recipient_id、event_type、relationship_id、created_at、read_at | 同一事务写入关系通知，仅接收者可读。通知不嵌入私人数据 |
| ai_runs | relationship_id、requester_id、operation、mode、source_revision、status、result、created_at | 标记真实或样例，记录最小生成依据。读取再次鉴权。不得记入原始凭据、私人备注或聊天内容 |
| request_receipts | account_id、operation、key、request_digest、resource_id | 按调用者、操作、幂等键唯一。只保存引用，重试时重新鉴权，不能绕过撤权 |

迁移 0020–0022 已实现训练记录、动作位置、逐组实际值、饮食记录、摄入条目与每日确认。set_logs 通过动作位置复合外键引用版本；记录携带 revision，确认携带不透明 basis。饮食误录删除保留 removed_at 占位并清空食物行；训练整次删除和反馈见下文0023–0025。进度及 AI 表仍属于后续设计。详见 [#57–#58 实施记录](implementation/57-58-records.md)。

迁移 0023–0025 已实现会话、消息、已读位置、记录反馈及训练 removed_at。反馈以记录／原关系复合外键绑定，恰选一类记录，每记录唯一；会话按反馈外键唯一，私聊按关系部分唯一。消息按发送者／客户端标识及会话／序号分别唯一；应用在稳定学员锁内推进 last_seq，已读只前进。训练误录删除清空实际组和动作行，不清除反馈父行；恢复同安排时重新使用冻结版本构造动作。进度及 AI 仍为后续设计。详见 [#60 实施记录](implementation/60-messages.md)。

## 关键约束与事务

以下片段用于评审约束语义，依赖已有表和迁移角色具备安装 btree_gist 的权限。参与排斥约束的列应非空。

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE UNIQUE INDEX one_active_coach_per_student
    ON coaching_relationships (student_id) WHERE ended_at IS NULL;

ALTER TABLE plan_versions
    ADD CONSTRAINT version_owner_kind UNIQUE (id, student_id, kind);

ALTER TABLE plan_windows
    ADD CONSTRAINT window_version_owner FOREIGN KEY (version_id, student_id, kind)
        REFERENCES plan_versions (id, student_id, kind),
    ADD CONSTRAINT window_once UNIQUE (version_id),
    ADD CONSTRAINT window_finite CHECK (
        NOT isempty(effective_days) AND NOT lower_inf(effective_days)
        AND NOT upper_inf(effective_days)
    ),
    ADD CONSTRAINT plans_cannot_overlap EXCLUDE USING gist
        (student_id WITH =, kind WITH =, effective_days WITH &&);

CREATE UNIQUE INDEX one_workout_per_slot
    ON workout_logs (slot_id) WHERE slot_id IS NOT NULL;

CREATE UNIQUE INDEX one_meal_per_slot
    ON meal_logs (meal_slot_id) WHERE meal_slot_id IS NOT NULL;
```

**写入顺序。** 同一学员的交付、开始执行、确认邀请和解绑先锁该学员的稳定账号行。再依次锁邀请或关系、草稿、适用区间、涉及的资源与实绩。同类多行按主键顺序取得，事务中重读当前资格。锁只覆盖数据库操作，不跨越教练思考、文件处理和模型请求。读流程不因预览长期持锁。

**交付。** 先检查身份与已提交的幂等结果，重新检查预览依据。截断被替换区间或移除空区间，再写入新版本、区间、日程、变更事件和回执。同类另一未来版本仍有冲突时整笔回滚。新版本较短也不复活旧安排。适用区间用来筛选未来与统计应执行任务，已执行详情按原引用查询。

**换教练。** 对有效邀请做条件更新，要求仅命中一行。校验当前关系与调用者所见一致后，先结束旧关系，再建立新关系。当天之前的安排保留，今天未开始的安排从待办移除，已开始的部分按实际记录保留。旧照片授权由关系结束立即失效。数据库写入与通知同成同败。

**横跨当天的特殊情况。** 结束关系时把旧区间截到今天之前。今天已开始的训练或饮食仍按原版本读取实绩和目标。新教练当天不得覆盖已有执行的同一类别。统计过去日期按有效安排与因解绑从区间截出的已开始安排取并集，以安排标识去重。取消的未开始任务不算漏练。

## 数据库验收

| 场景 | 预期结果 |
| --- | --- |
| 相邻两段训练区间、同期营养 | 允许。相同学员同类重叠一天则拒绝，不同学员允许 |
| 两连接消费同一邀请 | 仅一笔成功，失败者原关系不变。邀请失效和已有教练变动分别可重现 |
| 教练交付与学员开始操作竞争 | 恰有一个先提交，另一端按新状态拒绝过时操作，不能丢失实绩 |
| 交付写到中途失败 | 原区间恢复，无残留版本、事件或成功回执 |
| 同动作重复出现与自主训练 | 按动作位置和组序号去重，可空安排允许多条自主记录 |
| 历史食物更新、补录体重 | 昨日总量不变，较早补录不替换最新体重，旧计划快照不变 |
| 解绑后重连、照片撤权与误录删除 | 原会话只读，旧授权不复活，新教练无旧计划信息，删除实绩不再计入统计 |

建议在独立 PostgreSQL 空库应用迁移，使用两个连接与可控事务顺序验证。SQL 语法检查不能代替这些测试。参考 PostgreSQL 的[范围排斥约束](https://www.postgresql.org/docs/current/rangetypes.html#RANGETYPES-CONSTRAINT)、[部分唯一索引](https://www.postgresql.org/docs/current/indexes-partial.html)和[行锁顺序](https://www.postgresql.org/docs/current/explicit-locking.html)。

## 已实现的关系生命周期

`0003` 建立邀请、指导关系与通知，`0004` 补齐创建时间并将接受回执演进为通用 `request_receipts`。已执行迁移保留。关系的 `started_at` 同时记录建立时刻。`0004` 前未保存的创建时间使用迁移事务时刻补齐。

接受邀请、换教练和解除均先锁学员的稳定账号行，写入前重新核验会话与账号状态。管理员管理多个账号时按 UUID 顺序取锁，再复核权限。关系变化与通知同一事务提交。计划、聊天、照片和档案的具体访问规则随对应资源实现，不由本轮的状态提示代替验收。

照片迁移 0018–0019 分别建立元数据与 `(photo_id, relationship_id)` 唯一授权。当前关系内新拍照片初始化授权；历史补录须主动授权。撤回标记 revoked_at，解绑以 ended_at 立即使原授权失效；重连产生新关系，不复活旧授权。删除先提交不可读标记，再移除两种文件，清理失败可重试。0018 已执行后添加授权功能采用新迁移，保留已有元数据。

## 可选头像实施

0026追加avatars表：owner_id为账号外键兼主键，id唯一且每次替换生成新值，保存规范化图片尺寸和更新时间。头像与photos、photo_grants独立；一人最多一张。变更串行锁定所有者账号并核对所见头像标识，上传和清除复用请求收据，旧收据不能恢复已替换或已清除的头像。文件就绪后提交元数据，提交后撤销旧标识读取并清理旧文件；清理失败可同键重试。数据库与私有文件目录必须一起备份。

## AI草稿审核实施

0027追加ai_reviews，外键指向私人草稿与作者，保存最小输入、内部请求依据、原修订、来源／授权类型、提议、失败问题、供应商模型与用量。预览、pending、ready、failed、accepted和rejected由受权事务推进；采纳前重新鉴权并核对修订与输入。pending及幂等回执先提交，再等待外部网络；结果返回后新事务复核，不锁着数据库等供应商。旧结果不覆盖人工更新，采纳不产生交付版本。真实密钥不保存到业务表。

## 阶段复盘与草稿来源（#64）

0028增加独立StageReview，保存学员、作者、指导关系、7/30日、最小输入快照、生成状态、模式、授权范围、模型与用量，不以虚构草稿承载总结。0029在PlanDraft追加可空origin JSONB，保留复盘标识、建议序号、要求、日期与真实／样例来源。Plans模块负责创建新私人空草稿；学生锁串行化同建议创建，重复操作读取已有草稿。生成网络期间不持锁，完成与转稿前重算同一统计依据。原已交付版本及实绩不变。
