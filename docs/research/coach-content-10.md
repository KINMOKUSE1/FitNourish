# 教练端内容区：10 个可落地的优化点

范围：FitNourish 当前设计分支的内容区。顶部面包屑按用户最新决定保留；二级侧栏沿用当前通栏矩形菜单，本清单不调整导航。参考来自 Trainerize、Everfit 官方帮助中心的教练端网页截图。图中的红框、箭头和浮层来自原教程；原图直接保存，未重画为设计稿。下面的改法是针对 FitNourish 的设计判断，不代表竞品采用相同业务规则。

当前代码已包含趋势图、进度条和左右分栏。这次关注它们如何组合成可扫读、可比较的工作界面，而不是重复添加容器。每个指标按“数值 + 参照 + 图形”组织：比例用环形或进度条，时间变化用趋势图，组成用同单位图形，离散任务用状态点。

## 实施索引（后续落实）

下文保留最初调研时的观察与竞品截图。对应代码已按页面顺序落实，本索引记录源码实现，不代表已经做过浏览器视觉验收。

| 项 | 当前实现与记录 |
| --- | --- |
| 1 学员概览宽窄组合 | Overview.tsx/Overview.css 已包含主执行区、侧目标和备注；工作台另见 [独立实施](coach-dashboard-implementation.md)。 |
| 2 名单可比较执行 | [名单实施](roster-inline-execution.md)：行内训练/营养进度、8人分页、可见行取数，f71bbd5。 |
| 3 状态矩阵 | [进度复盘实施](progress-week-review.md)：复用WeeklyActivity，近30日按真实周窗口看，f32b67a。 |
| 4 体测小趋势 | Overview 的 MetricSnapshots 已使用真实测量值、区间变化与 MiniTrend，点击进入体测页。 |
| 5 目标倒计时 | Overview 的 GoalSnapshot 已包含真实阶段进度、目标/当前体重与截止倒计时，不对非量化目标造百分比。 |
| 6 每日营养比较带 | [每日营养实施](nutrition-source-insights.md)：实际/目标紧凑一行、领域图标与真实进度，de94a21。 |
| 7 宏量趋势 | [进度复盘实施](progress-week-review.md)：三项克数实际/目标小趋势，独立于能量坐标，0131a35/f32b67a。 |
| 8 食物来源 | [每日营养实施](nutrition-source-insights.md)：当日蛋白来源按foodId+state聚合，点击联动餐次和具体食物行，11d2d80/de94a21。 |
| 9 日历事件 | [计划编排实施](plan-calendar-density.md)：两行事件、状态符号、复用详情、单一计划资源入口，16d89d0/6303f16。 |
| 10 照片对比 | [照片实施](photo-comparison-refinement.md)：同角度最近两次、有效日期、紧凑时间条，1919e29。 |

用户要求不测试；上述实现均未运行测试、构建、类型检查、lint或自动化页面检查。仍需用户手工验收最终视觉与交互，不能把本索引当作全部体验已通过的结论。

## 1. 学员概览：宽主区 + 窄辅助列，按任务分配面积

![Everfit 教练端概览的宽窄模块组合](assets/coach-content-10/01-overview-composition.png)

来源：[Everfit 官方导航说明及概览截图](https://help.everfit.io/en/articles/10288220-new-interface-navigation-and-color-scheme)。

**借鉴的局部：** 宽训练摘要旁边并列目标、备注和资料等窄模块，各自按内容高度排布；卡片标题用领域图标帮助识别。

**当前可改：** 学员概览有多块汇总，但“今天做什么、最近执行如何、目标是什么”仍需要逐块阅读。把主区留给训练与营养两项执行摘要及一周记录，右侧紧凑放目标和私人备注；训练和营养保留同等地位，不以面积暗示营养只是辅助。

**数据与复用：** 现有 Overview 已读取 profile、7 日 progress、当前计划与当天 calendar。复用现有卡片、Lucide 图标；私人备注继续复用 NoteSheet 的关系级权限和接口。对应代码：frontend/src/coach/Pages.tsx。优先级：第一批。

## 2. 学员名单：把“近 7 日”入口变成能直接比较的两个小指标

![Trainerize 名单按周并列完成率环形图](assets/coach-content-10/02-roster-rings.png)

来源：[Trainerize 营养执行监测](https://help.trainerize.com/hc/en-us/articles/37755174287380-Monitoring-Client-Nutrition-Compliance)。

**借鉴的局部：** 相同尺寸的完成率环形图按列对齐，教练能比较同一学员的多个周期，也能比较不同学员。

**当前可改：** 名单执行摘要当前主要是“近 7 日”菜单入口，要打开后才读到执行情况。改为训练完成率、饮食记录齐全率两个紧凑图形，保留百分比和分子/分母；点击仍进入对应进度。无计划不能画成 0%。

**数据与复用：** 现有 RecentExecution 已读取单人 7 日 progress；仅加载可见行，避免一口气为整张名单发请求。用既有 ECharts 的环形配置或现有 Progress 呈现，不另加绘图引擎。营养“记录齐全率”保持本项目原口径，不能改称“营养达标率”。对应代码：frontend/src/coach/Students.tsx、frontend/preview/student-table.tsx。优先级：第一批。

## 3. 进度复盘：两行七列的状态矩阵，先看哪天断了

![Trainerize 一周完成状态矩阵与悬停图例](assets/coach-content-10/03-weekly-matrix.png)

来源：[Trainerize Client Insights Dashboard](https://help.trainerize.com/hc/en-us/articles/46648417703956-Using-the-Client-Insights-Dashboard)。

**借鉴的局部：** 同一周以固定日期列对齐不同任务，圆点形态和勾叉表达完成、遗漏、混合、未安排及未来。截图图例是悬停状态。

**当前可改：** 现有进度页把状态分散在两张大图的说明和每日明细表中。主图上方加入训练、营养两行状态点，点击某天打开现有明细；保留趋势图分析量的变化。先看中断位置，再看当天原因。

**数据与复用：** 使用 ProgressView 的 training.daily、nutrition.daily 及 period.endedThrough。训练部分完成、营养部分记录、未来日期按现有状态分别映射。使用日期网格、Lucide 与 Tooltip，无需自造图表交互。对应代码：frontend/src/coach/Progress.tsx。优先级：第一批。

## 4. 体测摘要：指标本身带小趋势，而不是每次都进入大图

![Everfit 体重和体脂的数值与小趋势卡](assets/coach-content-10/04-metric-sparklines.png)

来源：[Everfit Client Overview](https://help.everfit.io/en/articles/2972171-understanding-the-client-overview)。

**借鉴的局部：** 体重、体脂各自有最新值、单位、日期和小曲线，两个指标并排即可快速扫读。

**当前可改：** 体测页已存在主曲线，不需要重复重做。可在学员概览增加 2 个重点指标的小趋势，点击进入现有体测大图；体测页切指标时保留当前时间范围，减少重新定位。使用体重、腰围或体脂等实际已有记录。

**数据与复用：** 现有 measurementsQuery 按指标取记录，复用 metrics/Trend 和 ECharts；只有一条测量时显示一个真实点，不生成虚构趋势。当前概览未同时加载这些记录，需要补充相应前端查询。对应代码：frontend/src/coach/Body.tsx、frontend/src/metrics/Trend.tsx。优先级：第二批。

## 5. 当前目标：把“阶段目标 + 剩余天数 + 进度”前置到概览

![Everfit 目标与倒计时组合在紧凑侧卡中](assets/coach-content-10/05-goal-countdown.png)

来源：[Everfit 网页端 Goal & Countdown](https://help.everfit.io/en/articles/9710897-set-goal-countdown-for-clients-web)。

**借鉴的局部：** 目标文案与剩余天数放在一张窄卡，图标区分目标和事件，教练不用另开页面确认阶段。

**当前可改：** 现有体测页已经显示阶段进度，概览仍可把它提前展示：主要目标、当前至目标的进度、截止日期旁的大号剩余天数。只在目标有可量化进度时显示百分比，其他目标突出文本与时间。

**数据与复用：** 现有 GoalPage.summary 提供 progressPercent、daysRemaining、baselineKg、targetKg、latestKg。复用 Body 的阶段呈现、Progress、Target 和 CalendarClock。教练端继续按现有权限查看目标，不借设计新增修改权限。对应代码：frontend/src/coach/Body.tsx。优先级：第二批。

## 6. 每日营养：四个实际/目标指标压成一条比较带

![Everfit 每日宏量营养素进度条与下方饮食表](assets/coach-content-10/06-daily-nutrient-progress.png)

来源：[Everfit Nutrition Coaching: Macros](https://help.everfit.io/en/articles/4578482-nutrition-coaching-macros)。

**借鉴的局部：** 能量和三项宏量指标在一行内表达实际/目标，下方立即进入食物明细，没有四张大卡的重复容器。

**当前可改：** 现有 daily-intake-band 已收敛为横带，可以继续把目标值与实际值靠在一起，用细进度条或目标刻线表达差距，把日期操作并入页头；实际缺失显示未记录，而不是满背景的假进度。餐次选择与食物表保留左右分区。

**数据与复用：** NutritionDay 已有 actual、targets 和差值。复用现有 Progress，并在超出目标时用额外标记表达超额，避免条形被截到 100% 后信息消失。对应代码：frontend/src/coach/NutritionDay.tsx。优先级：第一批。

## 7. 营养复盘：同时看到能量走势和宏量结构

![Everfit 周报把每日能量、宏量结构和逐日数据分配到不同尺寸模块](assets/coach-content-10/07-nutrition-composition.png)

来源：[Everfit Macros Report](https://help.everfit.io/en/articles/4578482-nutrition-coaching-macros)。

**借鉴的局部：** 主图看每日能量，侧区显示目标，下面用另一幅较小的图补充宏量构成，而不是只有一张总能量图。

**当前可改：** 当前营养趋势主要看总 kcal，蛋白质、脂肪和碳水藏在明细弹窗。主图保留 kcal 实际与目标；下方增加三项宏量的实际/目标小图，共享日期，点击联动当天饮食。能量没超目标但蛋白质不足也能直接发现。

**数据与复用：** ProgressView.nutrition.daily 已有 actual、targets、nutrients。复用现有 ECharts 柱形图和 Tooltip。同一图中不把 kcal 和 g 混成一条坐标，也不把三项克数堆成总能量。对应代码：frontend/src/coach/Progress.tsx、frontend/src/progress/Chart.tsx。优先级：第二批。

## 8. 饮食明细：从“吃了多少”深入到“主要来自什么食物”

![Trainerize Nutrition Center 的蛋白质来源排行](assets/coach-content-10/08-food-source-ranking.png)

来源：[Trainerize 官方网页营养中心截图](https://help.trainerize.com/hc/article_attachments/47818562299668)。

**借鉴的局部：** 左上角按食物列出蛋白质来源和记录次数，将抽象营养总量还原成教练可以讨论的具体食物。这里借鉴的是来源排行，右侧饮水图不属于 FitNourish 当前范围。

**当前可改：** 当日饮食表旁边放紧凑的“蛋白质主要来源”，用食物名称、实际蛋白质克数和短横条显示前几项；与原食物行联动定位。先让教练知道差距来自早餐还是午餐、主要依靠什么食物，而不是再读一次长表。

**数据与复用：** 当日 record.items 已含实际份量和营养值，可按 foodId/名称聚合 proteinG。当前先覆盖当日，完整跨周排行需要完整周期食物数据，不能将分页中已加载的部分当全周。复用 Table、ECharts 横向柱形和已有食物图片映射。对应代码：frontend/src/coach/NutritionDay.tsx。优先级：第三批。

## 9. 计划日历：把状态塞进事件行，不再为每项写三行文字

![Trainerize 日历以空心与带勾圆点区分安排和完成](assets/coach-content-10/09-calendar-status.png)

来源：[Trainerize Client Calendar](https://help.trainerize.com/hc/en-us/articles/208689136-How-To-Setup-A-Client-s-Calendar)。

**借鉴的局部：** 每个训练是一条短事件行，空心与带勾图形承担状态表达，日期占用有限，主体留给安排。

**当前可改：** FitNourish 现有一周安排仍给每个项目分配名称、摘要和状态三行。保留训练/营养图标，标题旁放状态符号，下一行只保留组数或 kcal；日期缩为紧凑标题，点击事件看详情。保留本项目暖色与品牌色，不照搬图中的蓝绿项目色块。

**数据与复用：** CalendarView 已有项目类型、安排与执行状态；继续用现有 PlanWeek、CalendarEntry、WorkoutDetails 和 Dialog。压缩内容的组织方式，而不是只缩字号。对应代码：frontend/src/coach/PlanWeek.tsx。优先级：第二批。

## 10. 进度照片：用缩略时间轴选图，两张大图作为主内容

![Everfit 教练端照片对比：左侧日期缩略图，右侧并排照片](assets/coach-content-10/10-photo-comparison.png)

来源：[Everfit Progress Photos](https://help.everfit.io/en/articles/2836175-progress-photos)。

**借鉴的局部：** 日期和缩略图承担选择；两张照片占主要面积，角度筛选与日期贴近照片。用户通过看图完成任务，不必先填两组日期表单。

**当前可改：** 当前照片页虽然已有对比，但可以把选日期改成缩略图时间轴，最近两次同角度照片作为对比起点；正面、侧面、背面在顶部紧凑切换。统一照片显示区域，日期始终贴图显示。

**数据与复用：** 沿用现有已授权照片、日期、角度和查看权限。继续使用现有照片加载与签名访问方式；若补充同期体重，必须取对应日期测量，不把当前体重贴到历史照片上。复用 Tabs、现有图片预览和按钮，前期不需要增加拖拽图库。对应代码：frontend/src/coach/Photos.tsx、frontend/src/photos/PhotosPage.tsx。优先级：第三批。

## 推进顺序与组件选择

先做学员概览，落地第 1、3、4、5 点的概要；提交给用户手工查看后，再进入名单、每日营养和进度页。每次只实施一个页面，避免把调研清单直接变成一次全站改造。

shadcn 已有 [Radial](https://ui.shadcn.com/charts/radial)、[Bar](https://ui.shadcn.com/charts/bar)、[Area](https://ui.shadcn.com/charts/area) 示例，可以借鉴数值标签、图例、Tooltip 和卡片构图。官方图表基于 Recharts；本项目已有 ECharts，本轮方案优先扩展现有封装，避免仅为外观再维护一套图表引擎。图标继续使用 Lucide，结构与交互使用已有 shadcn/Radix 组件。

本次只收集资料并形成建议，未修改前端页面，未运行测试、构建、类型检查或自动化页面检查。截图是竞品官方参考，不是 FitNourish 已实现效果。
