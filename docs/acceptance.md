# 当前交付验收入口

最终产品规格见 [23 条 AC 与十项工作包](delivery/spec-and-plan.md)，当前界面和回归见 [交付验证](delivery/validation.md)。本页下文保留核心业务集成批次的逐项证据，按原提交追溯；AI 简化流程和完整双端界面以现行规格为准。

# 课程演示版验收

范围为 [规格#47](https://github.com/KINMOKUSE1/FitNourish/issues/47) 的23条AC及#65补充的PWA安装验证。原分支材料不参与验收。下表列出实际自动化入口；独立CI的最终状态在规格和实施Issue补记。

## 环境与证据

- Windows原生：Python3.12、PostgreSQL17、Node24.11.0、pnpm11.21.0、uv0.11.27；真实Chrome159.0.8154.108，1440×900及390×844，独立角色会话，零重试。
- 容器：Python3.12 slim、PostgreSQL17 Alpine、Caddy2.11.8、锁定依赖的生产React构建；新库迁移至0029、健康检查与数据库故障恢复、数据库及私有文件备份恢复。
- PWA：Debian容器、真实有窗口Chrome159.0.8154.112/Xvfb，Caddy本地CA在容器内受信，TLS1.3、真实安装与独立窗口启动、退出后401及空CacheStorage/localStorage/sessionStorage。未使用证书错误绕过。
- `acceptance-63`与`acceptance-64`保留六次真实DeepSeek请求，合计24993tokens，响应模型`deepseek-flash`。样例流程单独标识，CI不访问真实供应商。
- `acceptance-65`含550行权限矩阵、PWA JSON/截图、源库与恢复库核对摘要和双视口主线截图。路径为本机Codex可视化目录；仓库保留可重复运行的测试与[演示命令](demo.md)。

## 23条标准

| AC | 实际核验 | 自动化证据 |
| --- | --- | --- |
| 1 | 两角色注册、唯一邮箱、固定身份、会话恢复、退出及改密撤销 | `backend/tests/test_auth.py`、`e2e/auth.spec.ts` |
| 2 | 管理员禁用、恢复重新登录、重置和临时凭据只准改密、不得保留原临时密码 | `test_admin.py`、`e2e/admin.spec.ts` |
| 3 | 邀请注册与教练介绍、过期/撤销/消费、并发只一段关系、取消换教练不变 | `test_relations.py`、`e2e/relationships.spec.ts` |
| 4 | 双方解除通知、换教练停止未来旧任务、历史实绩保留、原私聊只读及新教练隔离 | `test_relations.py`、`test_messages.py`、`test_permission_matrix.py`、`e2e/acceptance.spec.ts` |
| 5 | 分步续填、训练/营养分别缺项、手工可存不完整草稿、生成与交付阻断、教练只读及私人备注隔离 | `test_profiles.py`、`test_ai_preview.py`、`test_ai_constraints.py`、`e2e/profiles.spec.ts`、`e2e/plans.spec.ts` |
| 6 | 80→76及补录78仍以76最新，旧计划80不变；70kg目标40%，无数值目标不造百分比 | `test_measurements.py`、`test_plans.py`、`test_demo_seed.py`、`e2e/foundations.spec.ts` |
| 7 | 三类计量动作及必填验证；停用不进新选择，旧安排和实绩仍能执行 | `test_library.py`、`test_workouts.py`、`e2e/foundations.spec.ts` |
| 8 | 生熟状态区分、负值拒绝、修改或停用不重算旧实绩及旧计划餐次 | `test_library.py`、`test_meals.py`、`test_nutrition_plans.py`、`e2e/meals.spec.ts` |
| 9 | 模板按值复制、同日两次独立训练、草稿私有、明确交付、重复请求去重 | `test_plans.py`、`e2e/plans.spec.ts` |
| 10 | 每日目标与餐次总量、复制后独立、营养独立交付及初始实绩为空 | `test_nutrition_plans.py`、`e2e/plans.spec.ts` |
| 11 | 当天已执行类别阻止覆盖、次日同类替换、冲突预览、撤回不恢复旧安排 | `test_plan_lifecycle.py`、`e2e/lifecycle.spec.ts`、`e2e/acceptance.spec.ts` |
| 12 | 逐组实际、刷新续练、休息、部分结束、补录/纠错、重复保存不重复计数、760kg | `test_workouts.py`、`e2e/workouts.spec.ts` |
| 13 | 三次完整两次为66.7%，补录重算、自主训练不冒充计划完成，跳过/漏练/休息分别处理，无计划不造0% | `test_progress.py`、`test_progress_boundaries.py`、`test_workouts.py`、`e2e/progress.spec.ts` |
| 14 | 150g=180kcal、纠错覆盖、加餐/补录/删除、未记录与未进食及完整确认分开 | `test_meals.py`、`e2e/meals.spec.ts` |
| 15 | 加餐进入日汇总，营养1/1达标与1/2齐全分别显示，90%/110%均计入，零目标不算比率，删除重算 | `test_nutrition_progress.py`、`test_progress_boundaries.py`、`test_meals.py`、`e2e/progress.spec.ts` |
| 16 | 训练/饮食反馈与私聊分开未读、重试去重、通知回原记录、空消息拒绝、解绑前打开的页面也禁止发送 | `test_messages.py`、`test_meal_feedback.py`、`test_message_boundaries.py`、`e2e/messages.spec.ts` |
| 17 | 按日同角度照片、单张历史授权、撤回与解绑后元数据集合/原图/缩略图重新鉴权 | `test_photos.py`、`test_permission_matrix.py`、`e2e/photos.spec.ts` |
| 18 | 真实训练/营养起草及自然语言改期；拒绝/明确采纳只改私人稿，生成中人工编辑保留 | `test_ai_provider.py`、`test_ai_samples.py`、`e2e/ai.spec.ts`及`acceptance-63`真实JSON |
| 19 | 有缺失的真实复盘标明时段、样本及不足；建议只转私人稿；超时/坏输出/无效引用/未解决限制阻断 | `test_stage_provider.py`、`test_stage_reviews.py`、`test_ai_constraints.py`、`test_ai_recovery.py`及真实复盘JSON |
| 20 | 五身份、22类资源、五阶段550次直接请求；拒绝不泄漏私人内容，照片撤权再测 | `test_permission_matrix.py`、`e2e/acceptance.spec.ts`及`permissions-matrix.json` |
| 21 | 双视口主流程、登录/空状态/保存/重试/无整页溢出；可信HTTPS实际PWA安装、独立窗口及退出缓存清理 | 多个`e2e/*.spec.ts`、`e2e/pwa.spec.ts`、`e2e/verify-pwa.mjs`及`pwa.json` |
| 22 | 检查最小实际输入，真实/样例单独记录；缺供应商与失败保留手工路径，不能把样例标作真实 | `test_ai_preview.py`、`test_ai_provider.py`、`test_stage_provider.py`、#63/#64真实证据 |
| 23 | 同一可重建五角色数据从邀请、双计划、执行、反馈、复盘、次日调整走到换教练；刷新/幂等/跨北京时间午夜/旧快照一致 | `app.demo_seed`、`test_demo_seed.py`、`test_progress_boundaries.py`、`e2e/acceptance.spec.ts`与备份恢复摘要 |

详细业务口径以正式规格原文及对应实施记录为准，表中为执行摘要。跨午夜采用受控外部时钟，公开接口核对23:59→00:01后实绩从今日转入历史，没有改写记录日期；浏览器主线使用实际演示日。

## 真实AI与样例

四次真实草稿调用：首次训练缺依据被阻止；补齐后训练、营养与自然语言改期经审核进入私人草稿，未直接交付。两次真实复盘均指出不足并保留未解决项，未转稿；第一次存在今日样本措辞错误，人工审查未标为正确，明确输入后第二次正确区分历史760kg/今天25kg和2天样本。

复盘样例另行验证了转训练及营养私人空草稿，再由教练填写并经正常交付；不冒充上述真实复盘已采纳。结构与引用校验不能保证AI每句话正确，固定统计和人工审核仍是依据。基础UI截图已查看，视觉打磨后置，尚未建立最终视觉回归基线。

## 未实测范围

Windows原生PWA安装、真实Android/iOS安装未实测；手机尺寸为响应式浏览器验证。公网部署、邮件短信、原生应用、离线写入、自动交付不属于本次交付。没有创建PR、改写共享历史或向Windows安装CA。旧工作树、用户研究文件及原生密钥均保留。
