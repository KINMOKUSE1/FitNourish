# ABC Trainerize 双端界面研究

2026-12-20 · FitNourish 设计参考 · 教练网页与手机、学员手机与网页

**建议先对读三组图。** 从[图 02 学员名单](https://help.trainerize.com/hc/article_attachments/37755671855764)到[图 05 单人档案](https://help.trainerize.com/hc/article_attachments/51937288067860)，看教练如何缩小范围。从[图 40 训练预览](https://help.trainerize.com/hc/article_attachments/43684900467988)到[图 43 逐组记录](https://help.trainerize.com/hc/article_attachments/50117156576276)，看学员开始训练后屏幕让出了哪些空间。从[图 52 建议餐单](https://help.trainerize.com/hc/article_attachments/43684900322324)到[图 58 实际摄入](https://help.trainerize.com/hc/article_attachments/43684960253204)，看“计划吃什么”和“吃了多少”如何分开。三组图回答的是同一个设计问题——用户进入下一步时，哪些信息必须留下？

资料来自 ABC Trainerize 帮助中心的操作教程，从 29 篇教程选取了 64 张静态图与 3 段动图。文内图号链接到官方原附件，末尾可逐张回查。图中红框、箭头、拼图来自原教程。根据教程重建了页面之间的操作路径，示例来自不同账号，数值不能前后相减。没有登录付费账号实测，也未用官网宣传图推断操作。

**版本读法**　[移动端改版说明](https://help.trainerize.com/hc/en-us/articles/42511289400980-What-Is-The-New-ABC-Trainerize-Mobile-App-Experience)指定 7.206 及以上版本，并附教练与学员两段演示。以该文核对新版导航，蓝色旧版评论、难度评分、拍照示例只用于理解动作。品牌色可变，部分 Insights 图带 Early Access 标记。图中出现某个按钮不能证明所有套餐都能看到它。下文“设计判断”和最后一节属于分析，正式范围以[产品定位](../product.md)为准。

## 一、先认清谁在操作

| 身份与设备 | 进入页面时要回答的问题 | 第一层及深入后的结构 | 图证与说明 |
| --- | --- | --- | --- |
| 教练网页 | 谁需要跟进？ | Overview 看全局，Clients 按人筛，Master Libraries 管内容，Messages 处理对话。打开个人后，左栏改为围绕该学员的日历、目标、训练、餐单和进度 | [图 01 总览动图](https://help.trainerize.com/hc/article_attachments/41348327881748)、[图 02 名单](https://help.trainerize.com/hc/article_attachments/37755671855764)、[图 05 个人进度](https://help.trainerize.com/hc/article_attachments/51937288067860) |
| 教练手机 | 先了解情况，还是现场帮忙记录？ | Clients 名单有 Insights 快捷入口。点姓名进入 Summary，再点 Open 则进入学员视图 | [洞察面板](https://help.trainerize.com/hc/en-us/articles/46648417703956-Using-the-Client-Insights-Dashboard)、[教练代记](https://help.trainerize.com/hc/en-us/articles/360035846651-How-To-Track-Workouts-For-A-Client) |
| 学员手机 | 今天要做什么？ | 新版样例底部为 Home、Calendar、Workouts、Goals、Meals。左上头像进设置，铃铛看通知，右下加号新增记录 | [图 31 新版 Home](https://help.trainerize.com/hc/article_attachments/43687028101140)、[图 54 展开加号](https://help.trainerize.com/hc/article_attachments/43684960257044)、[新版说明](https://help.trainerize.com/hc/en-us/articles/42511289400980-What-Is-The-New-ABC-Trainerize-Mobile-App-Experience) |
| 学员网页 | 我的安排和进展在哪里？ | Dash 展开今日清单，左栏可见 Calendar、Goals and Habits、Training Program、Meal Plan、Progress 等个人入口 | [图 35 本人 Dash](https://help.trainerize.com/hc/article_attachments/53642070071188)、[图 38 指标页](https://help.trainerize.com/hc/article_attachments/53642070072212)、[官方分别标注的两种设备](https://help.trainerize.com/hc/en-us/articles/53479045525140-How-to-Create-and-Manage-Step-Goals-for-Clients) |

**辨认技巧。** 教练进入学员视图后，很容易被底部导航误导。对照[图 28 教练代看](https://help.trainerize.com/hc/article_attachments/43684960469140)和[图 31 本人首页](https://help.trainerize.com/hc/article_attachments/43687028101140)，前者顶部有正在以教练权限查看的提示。类似地，教练和学员都能看 Schedule，只有教练能看 Activity。官方的[图 39 学员流程拼图](https://help.trainerize.com/hc/article_attachments/51937288092436)局部也画出了 Activity 标签，权限判断以[同文的明确说明](https://help.trainerize.com/hc/en-us/articles/46648417703956-Using-the-Client-Insights-Dashboard)为准。

## 二、教练网页怎样从全局走到一个人

![图 02 教练端 Clients 的 Nutrition 页签](https://help.trainerize.com/hc/article_attachments/37755671855764)

1. **总览提供线索。** [图 01 动图首屏](https://help.trainerize.com/hc/article_attachments/41348327881748)里，黑色栏负责找人和切业务，中间列出需要关注的学员，右边是近期动态。进入 Clients 后又多出一列浅色筛选区。主内容上方用 Summary、Exercise、Nutrition、Weight、Payment、Engagement 等页签切换比较维度。图 02 横向扫一行看一个人，纵向扫一列比较多人。[营养达标教程](https://help.trainerize.com/hc/en-us/articles/37755174287380-Monitoring-Client-Nutrition-Compliance)
2. **选择行与打开姓名是两种操作。** 勾选多行后用工具栏批量处理，点姓名则打开个人卡片。卡片覆盖原页面，顶部有 Summary、Consultation、Attachments、Notes、Forms 等页签。图 04 的 Compare 把两次问卷放在左右两边，各自选日期，教练无需记住上次答案。[批量处理](https://help.trainerize.com/hc/en-us/articles/29774243615508-How-to-Bulk-Assign-Actions-for-Clients) · [个人卡片入口](https://help.trainerize.com/hc/en-us/articles/4405482601364-Calories-or-Full-Macro-Tracking-In-App) · [问卷比较](https://help.trainerize.com/hc/en-us/articles/31369316335124-Sharing-Check-In-Forms-with-Clients) · [图 04 比较界面](https://help.trainerize.com/hc/article_attachments/46451401110420)
3. **打开个人后，导航跟着对象变化。** 对照图 02 和图 05 最左侧。品牌、全局找人和业务菜单让位给头像、姓名与个人功能。选 Progress 后，白色次级栏负责切具体指标，右边留给看板。设计判断是这种层次适合连续处理一个人的多个任务，频繁换人时则要检验回到原筛选结果的成本。[个人进度教程](https://help.trainerize.com/hc/en-us/articles/46648417703956-Using-the-Client-Insights-Dashboard)

![图 05 教练打开一名学员的 Progress 与 Insights Dashboard](https://help.trainerize.com/hc/article_attachments/51937288067860)

**新增学员是另一条起点。** 网页右上新建 → Client → 填资料并发送邀请。有登录权限的学员收到欢迎邮件，设密码后填写偏好和身体数据，教练启用问卷时再填写问卷，之后引导下载 App。图 07 和 08 出现手机浏览器地址栏，适合研究跨端衔接。[开户流程与动图](https://help.trainerize.com/hc/en-us/articles/208689006-What-Does-the-Client-App-Experience-Look-Like) · [新增学员](https://help.trainerize.com/hc/en-us/articles/208689066-How-To-Add-Clients-To-ABC-Trainerize) · [图 06 新建菜单](https://help.trainerize.com/hc/article_attachments/11009826618772) · [图 07 分步填写](https://help.trainerize.com/hc/article_attachments/360048369011) · [图 08 问卷](https://help.trainerize.com/hc/article_attachments/360048243432)

## 三、一堂训练如何到达某一天

### 教练先解决内容，再解决谁在何时使用

| 对象 | 所在界面与操作 | 修改的含义 |
| --- | --- | --- |
| Workout，一堂训练 | 在 Master Libraries 的 Workouts 或计划阶段内新建。选择类型，编排区块，放入动作，设组数、目标和休息 | 形成可以继续编辑或复用的训练内容。[训练编辑器](https://help.trainerize.com/hc/en-us/articles/208689086-How-to-Create-a-Workout-in-the-Master-Workout-Library) |
| Program，一个多日计划 | 在阶段内新建或导入训练。示例日历以七天一行排列，Day 1 从计划起点算起 | 同一个相对日程可以匹配不同开始日期。[阶段与日程](https://help.trainerize.com/hc/en-us/articles/115004404763-What-is-a-Phased-Program-and-How-to-Build-One) |
| 学员与计划的关系 | Summary & Subscribers 里选人、开始日、主计划或附加计划。另一入口是 Copy to → Client’s Program | 订阅者跟随主计划改动，独立副本可单独调整。两个入口的后果差异很大。[订阅](https://help.trainerize.com/hc/en-us/articles/115004411783-How-to-Subscribe-a-Client-to-a-Master-Program) · [复制的差别](https://help.trainerize.com/hc/en-us/articles/11402922731540-What-is-the-Difference-Between-Subscribing-and-Copying-a-Program-to-a-Client) |
| 某人的一次安排 | 个人月历以年月日定位，能筛选计划和事件。订阅计划从主计划日历排，自定义计划可从个人日历排 | 空心轮廓表示未来安排，实色加勾表示已完成。重复规则单独选择星期和持续周数。[日历说明](https://help.trainerize.com/hc/en-us/articles/208689136-How-To-Setup-A-Client-s-Calendar) · [网页排期](https://help.trainerize.com/hc/en-us/articles/208689046-How-To-Schedule-Workouts-and-Cardio-Activities-For-Clients-on-the-Web) · [图 21 重复规则](https://help.trainerize.com/hc/article_attachments/38171006438676) |

![图 12 Workout Builder 的编排区和素材区](https://help.trainerize.com/hc/article_attachments/56804042914452)

**编辑器的空间分配。** [图 11 空白](https://help.trainerize.com/hc/article_attachments/56804042913812)与[图 12 填入后](https://help.trainerize.com/hc/article_attachments/56804042914452)右侧始终保留素材区，动作缩略图帮助辨认，左侧宽画布把训练说明、添加区块和动作行按层次排开。切到[图 13 Workout Library](https://help.trainerize.com/hc/article_attachments/56804056197780)后，素材单位由单个动作变成已有训练，可作为区块加入。这样能在添加下一个动作时继续看前后顺序。代价是多列数值在窄屏上很难保持可读。[手工编排说明](https://help.trainerize.com/hc/en-us/articles/208689086-How-to-Create-a-Workout-in-the-Master-Workout-Library)

**AI 改变了输入方式。** [图 14 选择入口](https://help.trainerize.com/hc/article_attachments/53834351095316)→[图 15 双栏草稿](https://help.trainerize.com/hc/article_attachments/53834351102484)→[图 16 已创建](https://help.trainerize.com/hc/article_attachments/53834387197844)。对话在右，左边用表格展示可核对的动作、组次和休息。确认后生成普通 Workout，仍可查看、修改及分配。官方将它标为付费账户开放测试功能。这组图只支持“AI 辅助创建一堂训练”的判断，不能推出自动交付整期训练或营养计划。[AI Workout Builder](https://help.trainerize.com/hc/en-us/articles/45565151151508-Using-the-AI-Workout-Builder)

**用一个例子检查日期语义。** 假设计划第 1 天是周三，则第 3 天的训练落在周五。教练在[图 17 相对日程](https://help.trainerize.com/hc/article_attachments/27759076445332)看到 3，在[图 20 个人月历](https://help.trainerize.com/hc/article_attachments/48898421477140)找周五，学员从当天任务进入。已安排、学员可见、实际完成应分别判断，教练还能设置可提前查看的日程范围。[可见范围与日历](https://help.trainerize.com/hc/en-us/articles/208689136-How-To-Setup-A-Client-s-Calendar)

## 四、学员在健身房怎样使用手机

| 当天入口 | 开始之前 | 进行之中 |
| --- | --- | --- |
| ![图 31 当天首页](https://help.trainerize.com/hc/article_attachments/43687028101140) | ![图 40 预览](https://help.trainerize.com/hc/article_attachments/43684900467988) | ![图 43 逐组输入](https://help.trainerize.com/hc/article_attachments/50117156576276) |
| 横滑日期，检查当天任务 | 时长、器材、说明、动作清单 | 上次值、当前输入、加组、计时和保存 |

1. **找任务。** Home 把日期条和任务堆叠在同一屏。Calendar 便于按天翻找，Workouts 提供训练内容入口。图 32、33 用两种习惯展示从首页或日历进入同类详情的做法。训练安排也会出现在日历和当天待办。不要把习惯的单次完成按钮套到逐组训练上。[移动端概览](https://help.trainerize.com/hc/en-us/articles/213572566-How-Does-a-Client-Use-the-ABC-Trainerize-Mobile-App) · [日历事件](https://help.trainerize.com/hc/en-us/articles/208689136-How-To-Setup-A-Client-s-Calendar) · [两种打卡入口](https://help.trainerize.com/hc/en-us/articles/360037280071-How-Does-a-Client-Track-a-Habit)
2. **开始前判断能否做。** 图 40 先给预计时长、器材和动作概览。Start Workout 靠近底部。开始后，图 43 让输入表格占据大部分空间，保存移到顶部，动作旁保留备注和替换。器械被占时可以按肌群、器械和动作模式寻找替代。[预览与预填](https://help.trainerize.com/hc/en-us/articles/25453364076308-Auto-Fill-Exercise-Stats) · [训练中替换](https://help.trainerize.com/hc/en-us/articles/46226883603604-How-to-Substitute-Exercises-During-a-Workout)
3. **逐组输入时有三类数。** 动作标题下的要求属于计划，Previous 属于历史，Reps 和重量输入框属于本次。手机可选择沿用上一次同动作的数据。图 42 的数值已经出现在输入框，单看画面不能断定学员已完成该组。[自动预填](https://help.trainerize.com/hc/en-us/articles/25453364076308-Auto-Fill-Exercise-Stats) · [图 42 局部放大](https://help.trainerize.com/hc/article_attachments/43684900475028)
4. **结束时留下给教练的解释。** 教程演示训练后用 1–10 评分并补充感受，结果成为训练评论，也能在教练的活动流看到。把[图 47 难度评分](https://help.trainerize.com/hc/article_attachments/360039471651)和[图 25 活动流](https://help.trainerize.com/hc/article_attachments/46657772529172)并排看，可以发现学员的一次输入为什么要留在特定训练上。[主观难度反馈](https://help.trainerize.com/hc/en-us/articles/360033937932-How-to-Use-the-RPE-Rating-of-Perceived-Exertion-in-Your-Training)

**设计判断。** 手机里最稀缺的是输入时还能看到的参照信息。应重点观察键盘弹出后能否同时读到动作名、计划、上次成绩和本次输入。公开截图无法验证软键盘遮挡、意外退出续练、断网重试和部分完成时的真实行为。

## 五、营养指导怎样从计划走到复盘

| 学员看建议餐单 | 选取实际食物 | 保存前核对 |
| --- | --- | --- |
| ![图 52 餐单](https://help.trainerize.com/hc/article_attachments/43684900322324) | ![图 57 选择食物](https://help.trainerize.com/hc/article_attachments/43684960265876) | ![图 58 核对整餐](https://help.trainerize.com/hc/article_attachments/43684960253204) |
| 日期、图片、餐次、建议热量 | 数量、单位、勾选状态、累计值 | 餐次、整餐构成、逐项修改 |

这三张图分别展示三种操作，食物与总量来自不同样例。建议餐单中的 Ate Today 和从加号自行记录是两种入口。[餐卡操作](https://help.trainerize.com/hc/en-us/articles/32688664876308-Adding-Custom-Recipes-as-a-Client) · [应用内记录流程](https://help.trainerize.com/hc/en-us/articles/4405482601364-Calories-or-Full-Macro-Tracking-In-App)

### 教练先后面对三个不同的问题

- **怎样才算达标？** 在 Goals and Habits 创建 Daily Nutrition Goal，可只管热量、热量和蛋白质，或热量及完整宏量营养素，另设允许偏差和记录来源。例子中 2,000 千卡允许上下 10%，即 1,800–2,200 千卡。若还设了其他营养目标，单看热量在区间内仍不能判断当天达标。[目标规则](https://help.trainerize.com/hc/en-us/articles/360001127403-How-to-Create-a-Nutrition-Goal-for-a-Client) · [达标算法说明](https://help.trainerize.com/hc/en-us/articles/37755174287380-Monitoring-Client-Nutrition-Compliance)
- **今天建议吃什么？** 个人 Meal Plan 中的 Smart Meal Planner 属于增值模块。图 50 先设热量、比例、餐数、天数及限制，图 51 网页按天分行、按餐横排。图 52 手机改用顶部日期页签和纵向大图，点开可继续看份量、食材和步骤。官方指出餐数和偏好也会影响生成餐单与目标的差距。[生成与查看餐单](https://help.trainerize.com/hc/en-us/articles/360016477211-Create-a-meal-plan-using-the-Smart-Meal-Planner) · [网页及手机实图](https://help.trainerize.com/hc/en-us/articles/32688664876308-Adding-Custom-Recipes-as-a-Client)
- **实际记录能说明什么？** 教练从 Clients → Nutrition 横向看多人，再进某人 Progress → Nutrition Centre 看一周。长页把目标、各餐次记录数量、每日热量、宏量营养素和主要蛋白质来源放在一起。对某天有疑问，还可从 Activity 进入有评论区的饮食明细。[营养中心](https://help.trainerize.com/hc/en-us/articles/37755174287380-Monitoring-Client-Nutrition-Compliance) · [图 60 整页长图](https://help.trainerize.com/hc/article_attachments/38064557041300) · [图 62 单日详情](https://help.trainerize.com/hc/article_attachments/51937271404948)

### 学员没有照计划吃时

在已启用应用内记录的情况下，可从[图 54 加号](https://help.trainerize.com/hc/article_attachments/43684960257044)选 Meal，利用最近、收藏、自定义或搜索连续添加食物。选取页顶栏累计热量和数量，点 Review 后核对餐次与份量，最后 Log。餐次会根据手机时间自动归类，补录要特别检查日期和餐次。复用历史餐食，若同一主餐已存在，会遇到替换或作为加餐保留的选择。[应用内饮食记录](https://help.trainerize.com/hc/en-us/articles/4405482601364-Calories-or-Full-Macro-Tracking-In-App) · [图 55 常吃食物](https://help.trainerize.com/hc/article_attachments/43684900415252) · [图 56 搜索](https://help.trainerize.com/hc/article_attachments/43684960243348) · [图 59 历史餐食](https://help.trainerize.com/hc/article_attachments/43684900433556)

**数字解读的陷阱。** 官方周均热量和宏量营养素只按有追踪数据的天数计算。假设只记了周一 1,800 和周三 2,200 千卡，按此口径，日均摄入是 2,000 千卡。它描述这两天的均值，其余五天吃了多少仍然未知。教练判断前需要同时看到记录覆盖和达标情况。[周平均口径](https://help.trainerize.com/hc/en-us/articles/37755174287380-Monitoring-Client-Nutrition-Compliance)

## 六、复盘之后，反馈应该放在哪里

**教练手机有两条分叉。** 从名单点 Insights，进入 Overview、Activity、Schedule，分别回答整周表现、最近做了什么和接下来有什么。点姓名进入 Summary 后再 Open，可以在学员视图从日历或当天任务代记训练。两者都能看到同一个人，后一条路径可以改变其记录。[洞察面板](https://help.trainerize.com/hc/en-us/articles/46648417703956-Using-the-Client-Insights-Dashboard) · [教练代记](https://help.trainerize.com/hc/en-us/articles/360035846651-How-To-Track-Workouts-For-A-Client) · [图 23 快捷入口](https://help.trainerize.com/hc/article_attachments/46656232444564) · [图 27 个人摘要](https://help.trainerize.com/hc/article_attachments/43684960464148) · [图 29 代记日历](https://help.trainerize.com/hc/article_attachments/43684960466708) · [手机排期](https://help.trainerize.com/hc/en-us/articles/4811834191764-How-to-Schedule-Workouts-and-Cardio-Activities-for-Clients-on-the-Mobile-App)

**同一指标跨设备展示。** 看[图 34 手机步数](https://help.trainerize.com/hc/article_attachments/53642057264276)和[图 35 网页步数](https://help.trainerize.com/hc/article_attachments/53642070071188)，两者都把目标进度留在任务行。点开后，手机从[图 36 单日占比](https://help.trainerize.com/hc/article_attachments/53642070069524)切到[图 37 逐日柱形](https://help.trainerize.com/hc/article_attachments/53642070070292)，比较对象从昨天改成上周，网页则在[图 38 宽图](https://help.trainerize.com/hc/article_attachments/53642070072212)旁保留指标目录。更通用的交互差异是网页看板点图弹出详情，手机点小卡进入单独趋势页。[步数的学员视图](https://help.trainerize.com/hc/en-us/articles/53479045525140-How-to-Create-and-Manage-Step-Goals-for-Clients) · [看板详情](https://help.trainerize.com/hc/en-us/articles/46648417703956-Using-the-Client-Insights-Dashboard)

**教练看到的布局也有权限含义。** 网页可移动、调整部分卡片尺寸，移动端主要控制显隐。布局跟随教练账户，跨学员复用。学员看到所属教练配置的布局，可查看日程和进度，不能调整布局或访问教练动态。[看板配置与权限](https://help.trainerize.com/hc/en-us/articles/46648417703956-Using-the-Client-Insights-Dashboard)

| 这条信息说的是什么 | 放置位置 | 后续查找方式 |
| --- | --- | --- |
| “这个动作座椅调到 4” | 动作备注，双方共同更新同一条，覆盖后无版本历史 | 同一动作在其他训练里仍会出现。[动作备注](https://help.trainerize.com/hc/en-us/articles/48453656208660-How-to-Use-Exercise-Notes-in-Workouts) |
| “今天卧推凳被占了” | 本次训练的评论，可连续新增多条 | 回到那次训练看原因。[训练评论](https://help.trainerize.com/hc/en-us/articles/360027798711-How-to-Use-Client-Workout-Comments) |
| “这一天的饮食记录有疑问” | 从活动进入饮食详情，右侧可见评论区 | 对照当天摄入和目标。截图无法证明每个食物条目都有独立讨论串。[图 62 饮食详情](https://help.trainerize.com/hc/article_attachments/51937271404948) |
| “下周想改训练时间” | 独立消息。网页版会话列表、聊天内容、文件分列 | 通过沟通对象回查。[独立消息](https://help.trainerize.com/hc/en-us/articles/208688846-How-to-Send-and-View-Individual-Messages) |

进度照片还有一个比图表更早的设计问题。图 66 在拍摄前用眼睛和髋部参照线提示保持构图一致，同时提供选图、拍照和跳过姿势。这样能减少后续比较时的拍摄差异。此图无法证明照片转授权或撤回后的行为。[拍摄教程](https://help.trainerize.com/hc/en-us/articles/211359563-How-do-I-add-Body-Stats-or-Progress-Photo-Reminders-on-the-Mobile-App)

## 七、对 FitNourish 的设计启发

以下是可以带去画稿和可用性测试的问题。它们不改变[已确认的业务范围](../product.md)，也不预设最终导航。

| 画稿时先验证的任务 | 可以借鉴的做法 | 用来检验方案的具体情境 |
| --- | --- | --- |
| 教练找到今天要跟进的人 | 多人名单给出异常线索，个人页同时保留姓名、日期与返回位置 | 从营养记录缺失的名单进入一个人，反馈后返回，能否继续处理下一位？ |
| 教练审核 AI 草稿 | 结构化内容与修改要求并排。把保存草稿、确认交付及影响范围说清楚 | 换掉周五训练前，能否看出具体学员、受影响日期和已开始的训练？ |
| 学员逐组输入 | 同屏区分计划、上次、本次。开始前给器材和时长，开始后让出空间 | 做两组后退出再回来，能否指出哪组已经保存，哪组还没有做？ |
| 学员记录与餐单不同的午餐 | 建议餐单提供参照，实际记录允许纠错，保存前显示餐次和总量 | 晚上补记午餐，原来已经记过一项，能否避免记成晚餐或把原记录覆盖？ |
| 教练判断达标与跟进 | 同时呈现有记录的天数、目标、实际和可回查的明细 | 一周只记两天且均值刚好达标时，教练能否看出证据不足，并把反馈留在正确记录上？ |

对于单人交付，最有价值的验证是让同一笔数据走完两端。建议先用一名学员的周五训练和午餐画出“教练安排 → 学员实际记录 → 教练复盘留言 → 学员回看”的连续画面。角色、日期、计划与实际值应在每次切换后仍辨认得出。商业运营菜单、习惯、替换食谱、设备同步、教练代记和自定义看板只作为竞品背景。

## 原图索引

图号对应本地图集。每个链接直接打开官方附件，若失效，可由同节操作教程回查。动态图为 01、07、08。

### 从名单到个人档案

[01 全局总览 · 动图](https://help.trainerize.com/hc/article_attachments/41348327881748) · [02 学员名单](https://help.trainerize.com/hc/article_attachments/37755671855764) · [03 多选后的工具栏](https://help.trainerize.com/hc/article_attachments/29774205355284) · [04 学员卡片与表单对比](https://help.trainerize.com/hc/article_attachments/46451401110420) · [05 进入单人工作区](https://help.trainerize.com/hc/article_attachments/51937288067860) · [06 邀请入口](https://help.trainerize.com/hc/article_attachments/11009826618772) · [07 首次填写档案 · 动图](https://help.trainerize.com/hc/article_attachments/360048369011) · [08 入门问卷 · 动图](https://help.trainerize.com/hc/article_attachments/360048243432)

### 训练的编排与交付

[09 阶段内的训练列表](https://help.trainerize.com/hc/article_attachments/27759108746516) · [10 先定训练类型](https://help.trainerize.com/hc/article_attachments/56804042912788) · [11 未填充的编辑器](https://help.trainerize.com/hc/article_attachments/56804042913812) · [12 有内容的编辑器](https://help.trainerize.com/hc/article_attachments/56804042914452) · [13 复用一整堂课](https://help.trainerize.com/hc/article_attachments/56804056197780) · [14 手工与 AI 分流](https://help.trainerize.com/hc/article_attachments/53834351095316) · [15 先核对结构化草稿](https://help.trainerize.com/hc/article_attachments/53834351102484) · [16 确认创建后的回执](https://help.trainerize.com/hc/article_attachments/53834387197844) · [17 计划内的相对日期](https://help.trainerize.com/hc/article_attachments/27759076445332) · [18 关联订阅者](https://help.trainerize.com/hc/article_attachments/5521796526228) · [19 建立独立副本](https://help.trainerize.com/hc/article_attachments/11403791096340) · [20 个人的实际月历](https://help.trainerize.com/hc/article_attachments/48898421477140) · [21 重复排期](https://help.trainerize.com/hc/article_attachments/38171006438676) · [22 区别已安排与完成](https://help.trainerize.com/hc/article_attachments/9632849953812)

### 教练在手机上带练

[23 从名单直达进度](https://help.trainerize.com/hc/article_attachments/46656232444564) · [24 单人洞察概览](https://help.trainerize.com/hc/article_attachments/46657772524692) · [25 回看活动](https://help.trainerize.com/hc/article_attachments/46657772529172) · [26 检查日程](https://help.trainerize.com/hc/article_attachments/46657772529556) · [27 从摘要进入代操作](https://help.trainerize.com/hc/article_attachments/43684960464148) · [28 教练眼中的学员首页](https://help.trainerize.com/hc/article_attachments/43684960469140) · [29 另一条代记录路径](https://help.trainerize.com/hc/article_attachments/43684960466708) · [30 在学员视图追加安排](https://help.trainerize.com/hc/article_attachments/43684960153748)

### 学员怎样找到今天

[31 新版首页](https://help.trainerize.com/hc/article_attachments/43687028101140) · [32 从首页完成任务](https://help.trainerize.com/hc/article_attachments/48738252278164) · [33 从日历完成任务](https://help.trainerize.com/hc/article_attachments/48738252281364) · [34 手机上的步数目标](https://help.trainerize.com/hc/article_attachments/53642057264276) · [35 网页上的同类目标](https://help.trainerize.com/hc/article_attachments/53642070071188) · [36 单日详情](https://help.trainerize.com/hc/article_attachments/53642070069524) · [37 一周详情](https://help.trainerize.com/hc/article_attachments/53642070070292) · [38 网页上的周期比较](https://help.trainerize.com/hc/article_attachments/53642070072212) · [39 从日程进入训练详情](https://help.trainerize.com/hc/article_attachments/51937288092436)

### 从训练预览到反馈

[40 开始前先了解整堂课](https://help.trainerize.com/hc/article_attachments/43684900467988) · [41 可选的历史预填](https://help.trainerize.com/hc/article_attachments/43684960288020) · [42 逐组记录的列结构](https://help.trainerize.com/hc/article_attachments/43684900475028) · [43 训练中的完整屏幕](https://help.trainerize.com/hc/article_attachments/50117156576276) · [44 现场找替代动作](https://help.trainerize.com/hc/article_attachments/50117139961748) · [45 跨次沿用的动作备注](https://help.trainerize.com/hc/article_attachments/48461216810644) · [46 只属于这次的评论](https://help.trainerize.com/hc/article_attachments/360027478652) · [47 结束后的主观难度](https://help.trainerize.com/hc/article_attachments/360039471651)

### 从营养目标到每一餐

[48 每日目标](https://help.trainerize.com/hc/article_attachments/48980291097108) · [49 设置数据来源](https://help.trainerize.com/hc/article_attachments/48980291095956) · [50 生成餐单的条件](https://help.trainerize.com/hc/article_attachments/22049676234900) · [51 教练按天浏览餐单](https://help.trainerize.com/hc/article_attachments/32728883023764) · [52 学员按天看餐单](https://help.trainerize.com/hc/article_attachments/43684900322324) · [53 从计划点进食谱](https://help.trainerize.com/hc/article_attachments/43684900296724) · [54 记录实际摄入](https://help.trainerize.com/hc/article_attachments/43684960257044) · [55 先找常吃的食物](https://help.trainerize.com/hc/article_attachments/43684900415252) · [56 按关键词补充](https://help.trainerize.com/hc/article_attachments/43684960243348) · [57 选中后仍可继续找](https://help.trainerize.com/hc/article_attachments/43684960265876) · [58 保存前再核对](https://help.trainerize.com/hc/article_attachments/43684960253204) · [59 复用过去的一餐](https://help.trainerize.com/hc/article_attachments/43684900433556) · [60 营养中心长页](https://help.trainerize.com/hc/article_attachments/38064557041300)

### 复盘与跟进

[61 日程和活动并列](https://help.trainerize.com/hc/article_attachments/51937288070164) · [62 从动态追到饮食明细](https://help.trainerize.com/hc/article_attachments/51937271404948) · [63 网页端展开指标](https://help.trainerize.com/hc/article_attachments/51937288086036) · [64 手机上的进度摘要](https://help.trainerize.com/hc/article_attachments/46657896270356) · [65 手机端展开指标](https://help.trainerize.com/hc/article_attachments/46657934222612) · [66 进度照取景引导](https://help.trainerize.com/hc/article_attachments/4866474253076) · [67 独立消息工作区](https://help.trainerize.com/hc/article_attachments/4406873064212)
