# 教练内容区优化实施记录

采用逐页实施、逐页本地提交。顶部面包屑、主栏品牌色以及二级栏的通栏直角结构按用户最新决定保留。不运行测试、构建、类型检查或自动化页面检查，页面效果由用户手工验收。源码修改不等同于已通过浏览器验收。

## 第一页：学员概览

- 宽主区承载等宽训练/营养摘要、一周执行矩阵及实际体测小趋势；窄列承载阶段目标、私人备注及档案准备状态。
- 执行摘要保留今日实际、目标参照、近 7 日比例、实际计数及当前计划入口；训练和营养使用同等信息层级。
- 一周执行使用形态和颜色共同表达完成、部分、遗漏、未安排与待完成。悬停查看状态，点击 Popover 看当天实际数值，营养可直接打开所选日期。
- 测量概览使用现有 measurements API 的最近 30 条记录，按实际存在的指标选择最多两项；显示真实观测曲线、最新值、日期和本次展示区间的变化。单个观测只绘制点。
- 阶段卡使用既有 goals 查询提供的 progressPercent、targetKg、latestKg、daysRemaining，未新增目标编辑权限。
- 备注预览与现有 NoteSheet 共用 privateNoteQuery 和关系级缓存；保存后概览预览随缓存更新。账号、权限和后端数据规则未修改。

### 复用来源

- Card、Tooltip、Skeleton：直接采用 [shadcn new-york-v4 官方源码](https://github.com/shadcn-ui/ui/tree/main/apps/v4/registry/new-york-v4/ui)，与工作区已有 Button、Popover、Table、Progress 保持同一实现系列；没有改用 Base UI 版本。
- 环形图：基于 [Apache ECharts 官方 Doughnut 配置](https://echarts.apache.org/handbook/en/how-to/chart-types/pie/doughnut/)，采用 [shadcn Radial](https://ui.shadcn.com/charts/radial) 的中心数值构图。没有手写 SVG 扇形。
- 迷你趋势：复用项目 metrics/Trend 的 ECharts LineChart 与 SVG renderer 方式，压缩为摘要图；不引入第二套图表引擎。
- 交互使用已有 Radix/shadcn 组件；领域图标来自既有 Lucide 版本。数据状态映射按项目实际接口建立。

### 已沉淀的复用件

- coach/charts/ChartCanvas：复用 ECharts 初始化、尺寸观察及卸载释放。
- coach/charts/CompletionRing：比例及无可统计安排的环形呈现。
- coach/charts/MiniTrend：实际测量记录的小趋势。
- coach/WeeklyActivity：训练与营养按日期对齐的执行矩阵，供后续进度页复用。
- privateNoteQuery、recentMeasurementsQuery：带账号/关系边界的查询配置。

### 后续顺序

1. 当前学员概览交付手工查看。
2. 学员名单：在可见行展示训练完成率与饮食记录齐全率，复用 CompletionRing。
3. 每日营养：实际/目标比较带和具体食物来源。
4. 进度复盘：复用一周矩阵，补充三项营养素的实际/目标比较。
5. 计划日历及进度照片：按已记录的竞品参考逐页推进。

研究中第 1 项本轮落地到概览；第 3、4、5 项完成概览层面的呈现，专门业务页后续继续处理。其余项目尚未实施，不将十项调研记为十项已完成。

## 样式入口修正

用户截图显示计划页、档案页和侧栏的标题、边框、margin/padding 同时失效。源码中 App 静态导入 Pages → Overview，Overview 又独立导入 components 层 CSS；main.tsx 原来在 App 之后才导入 styles.css，使 components 首次声明早于 Tailwind 的 base 层，Preflight 的重置因层级靠后而覆盖既有业务组件。

修正：main.tsx 先载入全局样式再载入 App；styles.css 显式声明 theme、base、components、utilities 的固定顺序，并集中导入 coach、Overview 与共享图表样式。组件模块不再独立抢先声明 CSS 层。保留页面设计与用户工作，没有回退已有成果或以逐页重写样式替代入口修正。

依据：[Tailwind Preflight 的层顺序与基础重置说明](https://tailwindcss.com/docs/preflight)。本次通过源码及用户截图定位，没有运行测试、构建或自动化页面检查；修正后的实际画面仍待用户手工确认。
