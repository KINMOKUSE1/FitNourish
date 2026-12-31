# 从对象到界面

本轮依据是当前工作区的研究、项目接口和演示库。旅程是场景假设，不作为用户访谈或定量证据。以下记录按可验证任务组织。

## 阅读与核对

[旅程](research/student-journey.md) 从邀请到停止指导，和 [需求](research/student-needs.md) 的七条主线对应。J01 缺资料与等待交付要分清，不推测教练正在起草。J02 第一次读一周，执行时看当天，交付时间与生效日不同。J03 第四组只做八次，批量操作不能把八次改回十次。J04 推荐熟米饭 200 g，实吃 150 g 改为 120 g，不改推荐。J05 近 7 / 30 日与未结束的今天分开。J06 私聊与记录反馈有不同的原文和权限。J07 解除后仍能自主记录，不凭空生成下一周。

[概念表](research/student-concepts.md) 和 [关系图](research/student-object-map.svg) 解决谁拥有对象、什么能继续编辑。[索引 SVG](research/student-object-index.svg) 与 [索引 PDF](research/student-object-index.pdf) 的七组原始条目将关联、内容、元数据拆开。[排序 PDF](research/student-object-ranked.pdf) 共 15 页，42 列对象。同一属性在两种情境里变换位置是这里最有用的地方。

|对象群|在操作时|回看或判断时|
|---|---|---|
|A 身份、关系、就绪|先看邀请人和切换后果|旧权限、起止时间和具体缺项|
|B 档案、身体|输入当下要测的一项|按时间、指标和拍摄角度找可比项|
|C 周计划、版本和日程|今日安排进记录|从版本找生效范围，交付不等于执行|
|D 训练、动作、组|目标、实际、下一组，日期靠后|先日期，再看相同动作。60 kg 从 38 到 40 次只给该动作多算 120 kg|
|E 目标、餐、食物和实际|从推荐带入，区分生熟与实际克数|先问记录齐不齐，再比较目标|
|F 私聊、反馈、建议、通知|保留所指记录|未读不能当作待办，私人备注不能当作反馈|
|G 阶段与趋势|标清目标、时间、分母|额外训练不填计划缺口，完整记录天数与可判定达标天数分列|

[信息架构](research/student-information-architecture.pdf) 第 1–4 页给出排序依据，5–8 页拆分当天、计划、进度与独立查找，9 页六条树测试，10–12 页关系和整树。用它检查跨入口能否找到同一对象，不能直接把每一列变成导航。

- [训练](research/student-workout-flows.pdf) 1–3 页快速与逐组共用实际记录，4–6 页首次保存触发休息，修改或最后一组不重启，7–8 页器械占用时可跳做，10/11 加两组仍然没做齐。9 页的加组、暂停累计、跨设备唯一性不能靠本地计时器冒充。
- [饮食](research/student-meal-flows.pdf) 1–3 页搜索多项和改餐，原全天 1020 减旧餐 420 加新餐 540 应得 1140。4–5 页区分未记录、未进食、待确认、齐全，失败保留编辑内容，私密草稿不落公共缓存。
- [身体](research/student-body-flows.pdf) 1–3 页多个指标可以部分失败。4–5 页默认私密是假设，实际上传可能按指导开始日期授权。6–8 页同角度可比才有意义。9–10 页代表照片、测量删除等不能虚构接口。
- [教练任务核对](research/coach-task-api.md) 的 78 路径、102 操作是当时的盘点。实际以生成类型和请求为准。关系分页后取档案与进度，筛选要说明范围。消息分页不能推断某人没有消息。
- [Trainerize 索引](research/trainerize.md) 涵盖 67 幅图及教程线索。重点复核原图见下表。[Cronometer](research/cronometer-mobile.html) 逐图查看 66 幅。1–12 已摄入和剩余可切换，13–24 餐旁加号与全局添加语义不同，25–32 键盘与已选列表争空间，33–39 多入口超出了本项目能力，40–48 平均值应说明天数，49–60 重复录入需确认，61–66 确认当前客户是跨角色操作的前提。

## 商业界面实图笔记

以下为公开产品截图和厂商演示中的可见布局，含不同年代的版本。没有登录竞品私有后台。只引用来源，不将其素材放到应用里。

|界面与原图|看到了什么|取舍|
|---|---|---|
|Trainerize [1](https://help.trainerize.com/hc/article_attachments/37755671855764) [2](https://help.trainerize.com/hc/article_attachments/51937288067860)|名单和洞察分层，姓名同行有缩略完成指标|名单直接比较分子和分母，点入依据|
|Trainerize 编排 [1](https://help.trainerize.com/hc/article_attachments/56804042913812) [2](https://help.trainerize.com/hc/article_attachments/56804042914452) [3](https://help.trainerize.com/hc/article_attachments/56804056197780) [4](https://help.trainerize.com/hc/article_attachments/53834351102484)|右边换动作或训练资源，左侧保留编排。生成结果有独立区域|选择资源时不移走目标组，生成与交付分离|
|Trainerize 执行 [1](https://help.trainerize.com/hc/article_attachments/43684900467988) [2](https://help.trainerize.com/hc/article_attachments/50117156576276) [3](https://help.trainerize.com/hc/article_attachments/32728883023764) [4](https://help.trainerize.com/hc/article_attachments/43684960257044) [5](https://help.trainerize.com/hc/article_attachments/43684960253204) [6](https://help.trainerize.com/hc/article_attachments/51937271404948)|训练说明与逐组输入分开，餐单与核对摄入分开|实际值不能由推荐静默代填|
|TrueCoach [1](https://truecoach.co/features/program-workout-builder/) [2](https://truecoach.co/) [3](https://truecoach.co/)|周列、姓名、编辑区和讨论保留上下文|周列适合看跨度，长组次应独占编辑宽度|
|Everfit [1](https://everfit.io/ai-suite/) [2](https://everfit.io/capterra-signup/) [3](https://blog.everfit.io/3-exciting-upgrades-for-exercise-library)|周期图并排同一动作，替代动作依附原动作|不暗示支持自动周期递增|
|Hevy / Strong / Ladder [1](https://help.hevyapp.com/hc/en-us/articles/33106320824727-Everything-You-Need-to-Know-About-the-Hevy-App-2025-Features-Guide) [2](https://help.strongapp.io/article/229-my-first-workout) [3](https://offer.joinladder.com/wellness-training/lk)|前两者逐行输入与勾选，后者动作占据焦点|目标与已存分列，确认键挨着输入|
|MacroFactor / Foodnoms [1](https://help.macrofactorapp.com/en/articles/218-how-to-configure-your-food-timeline) [2](https://help.macrofactorapp.com/en/articles/218-how-to-configure-your-food-timeline) [3](https://www.macstories.net/reviews/foodnoms-2-refreshes-its-design-and-adds-refinements-to-nutrition-logging-and-goal-tracking-throughout/) [4](https://foodnoms.com/news/daily-summary)|时间轴上方固定总量，另一种做法按餐收拢且有周比较|以计划餐定位，用同一量纲比目标与实吃|
|Apple 健康 / Withings [1](https://support.apple.com/guide/iphone/view-your-health-data-iphe3d379c32/ios) [2](https://support.withings.com/hc/en-us/community/posts/11251967828497-Health-mate-App-changes) [3](https://www.withings.com/ca/fr/body-plus)|短句比较时段，体重曲线侧标刻度、定位读数|先给区间和变化，再让读者检查依据|
|WHOOP / Oura [1](https://www.whoop.com/us/en/thelocker/fitness-instructor-being-better-coach-athlete-mom/) [2](https://www.whoop.com/us/en/thelocker/sailors-optimize-training-olympics/) [3](https://support.ouraring.com/hc/en-us/articles/360025445994-Edit-Bedtime-and-Wake-Up-Time)|多种单位分轴，睡眠阶段和动作共享一条时间轴|不合成健康分。共用时间，不共用异量纲纵轴|
|Linear / Notion [1](https://linear.app/now/descript-internal-guide-for-using-linear) [2](https://linear.app/docs/custom-views) [3](https://www.notion.com/help/guides/database-properties-help-organize-your-teams-information)|紧凑行与侧面详情保留选中对象，属性按列对齐|工作台节省纵向空间给真实姓名和异常|
|Figma / Raycast [1](https://help.figma.com/hc/de/articles/360041539473-Rahmen-Frames-in-Figma-Design) [2](https://www.figma.com/blog/our-approach-to-designing-ui3/) [3](https://www.git-tower.com/blog/mastering-raycast)|层级、属性和当前选择相关，结果旁展示命令|目录与动作跟随当前对象|
|TradingView / Datawrapper [1](https://www.tradingview.com/blog/en/symbol-details-updates-29971/) [2](https://academy.datawrapper.de/article/47-customizing-your-line-chart) [3](https://www.datawrapper.de/academy/annotate-tab) [4](https://academy.datawrapper.de/article/267-how-to-create-your-first-line-chart)|右侧读轴、直接标注和弱化背景序列|保留准确原值，避免每条数据都抢焦点|
|Nike Run Club / Strava [1](https://www.nike.com/nz/nrc-app) [2](https://www.inkl.com/news/strava-strives-to-settle-subscriber-strife-with-suite-of-new-updates) [3](https://www.bonecollection.com/zh-hant/blog/item/3135-strava-users-guidance)|距离或时长主导，次要指标有秩序地排成行|当前组与摄入数字要能在手持时快速读出|
|On / Rapha [1](https://commerce-ui.com/insights/best-21-fashion-pdp-examples-in-2024) [2](https://commercialtype.com/news/custom_typefaces_for_rapha) [3](https://www.dtcpatterns.com/dtc-patterns-articles/designed-to-combine-rapha-boosts-aov-with-custom-bundles)|大面积产品本身，紧凑标题和留白，细线分区|品牌靠比例、字形和节奏，执行页无需装饰性风景|
|小宇宙等中文应用 [1](https://www.woshipm.com/it/6151768.html) [2](https://tech.sina.cn/2020-04-02/detail-iimxxsth3340585.d.html) [3](https://www.woshipm.com/evaluating/5735772.html)|标题、描述、时间在同一左边界，播放控制留在下沿|中文用字重与间距分层，单手常用操作靠近内容|
