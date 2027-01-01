# 原始图库补齐记录

本批只补素材与名称映射，保留已确认的动作库、食物库布局。文件直接下载来源站的原文件，未绘制、合成、裁剪或重编码。

## 已接入

| 覆盖条目 | 原始素材 | 作者 | 许可 | 匹配依据 |
| --- | --- | --- | --- | --- |
| 原味酸奶 | [Plain Yogurt.jpg](https://commons.wikimedia.org/wiki/File:Plain_Yogurt.jpg) | Alabama Extension | [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.en) | 白色原味酸奶原图；只映射原味酸奶，不扩大到水果酸奶。 |
| 三文鱼 | [Cooked salmon steak.jpeg](https://commons.wikimedia.org/wiki/File:Cooked_salmon_steak.jpeg) | Hermann Kaser from London, United Kingdom | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0) | 已烹饪的三文鱼排，对应演示数据中的熟制三文鱼；不映射生鱼或其他鱼种。 |

原文件保存在 `frontend/public/library-media/`，逐张署名、许可、原页面与下载地址保存在 `credits.json` 和 `frontend/src/library/media.json`。收集脚本已纳入两条来源，重新收集会保留这两个映射。

已有燕麦粥、糙米饭、鸡胸肉和西兰花均保留原图。至此演示食谱中的六种食物均有名称匹配素材。

## 未采用的动作候选

- wger 的 Dumbbell Goblet Squat 图片 328 实为脚跟垫高的变式；329 为白图。未映射到普通哑铃高脚杯深蹲。
- wger 的 Dumbbell Romanian Deadlift 图片 590 虽由 API 标注 CC BY-SA 4.0，但原画面带第三方品牌水印，暂不作为已核实原始素材接入。
- 杠铃罗马尼亚硬拉、普通哑铃硬拉、壶铃高脚杯深蹲不替代哑铃版本；AI 辅助改绘素材不在本批原图范围内。

继续查找器械与动作都准确、来源可追溯的原图。没有准确图片的动作保留现有占位。

## 范围与核对

只核对了原素材内容和公开署名元数据。按用户要求没有执行测试、构建、类型检查或页面自动化视觉检查。

## 第二批已接入

| 覆盖条目 | 原始素材 | 作者与许可 | 采用范围 |
| --- | --- | --- | --- |
| 苹果、[示例] 苹果 | [Apple-001.jpg](https://commons.wikimedia.org/wiki/File:Apple-001.jpg) | Amada44 / 作者释放至公有领域 | 白底完整生苹果原照。 |
| 俯卧撑、[示例] 俯卧撑 | [Push-ups-1.png](https://commons.wikimedia.org/wiki/File:Push-ups-1.png) | Everkinetic / CC BY-SA 3.0 | 仅一张起始姿势原图。第二姿势下载遇 429，未将其说成完整动作序列。 |
| 平板支撑、[示例] 平板支撑 | [Plank exercise.svg](https://commons.wikimedia.org/wiki/File:Plank_exercise.svg) | Pk0001 / CC BY-SA 4.0 | 用 Commons 官方预览确认前臂与脚尖支撑；接入未改动的原始 SVG。 |
| 橄榄油、[示例] 橄榄油 | [Pexels 33783](https://www.pexels.com/photo/bowl-being-poured-with-yellow-liquid-33783/) | Pixabay（Pexels 投稿者）/ [Pexels License](https://www.pexels.com/license/) | 原始 5472 × 3648 照片，玻璃碗倒油与橄榄同画面；应用内展示食材，不作为图库分发。 |

第二批实际接入 **4 个对象、4 个原始文件**。两批合计新增 **6 个对象、6 个原始文件**。库页布局和素材消费者代码没有修改；新对象同时匹配现有种子的 `[示例] ` 前缀。

### 留缺与淘汰

- 豆腐：GTSPACE 的 `ToFu.jpg` 原文件下载遇 429，停止重试；David E Mead 的 `Tofu (marketed).jpg` 虽为 CC0，但市场容器画面有杂物与飞虫，未采用。
- 橄榄油：`Olio d’oliva.jpg` 微距画面辨识度低；`OliveOil.png` 是实验室式小瓶，未选作食物图。
- 大米生/熟同名而状态不同，现有素材消费者只按名称匹配，本批不接入会混淆生熟的米图，也不扩大修改消费者。
- 高脚杯深蹲和哑铃罗马尼亚硬拉继续留占位，未使用杠铃、壶铃或其他硬拉变式顶替。

本轮下载而未采用的候选已移至忽略目录 `.local/`；不会被应用公开提供或进入提交。仅原素材核对，没有测试、构建、类型检查或页面自动化视觉检查。


## 当前可选库清理与补图

- 将专用本地演示库中的“虚构哑铃动作-41cabe493a86”和“虚构示例食物-41cabe493a86”从可选库移除。两者被历史记录引用，复用现有版本化停用逻辑，保留旧资源版本和历史数据；修改前快照保存在 Git 忽略的 .local 目录。
- 为哑铃高脚杯深蹲、罗马尼亚硬拉各补两张相关动作照片。来源为 [free-exercise-db](https://github.com/yuhonas/free-exercise-db)，来源、许可与变式说明保存在 media.json 和 credits.json；原许可文件随图片保存。
- 高脚杯深蹲使用壶铃变式照片；硬拉使用哑铃直腿硬拉的相关参考照片，均保持原图，不冒充精确动作教程。
- 继续使用现有 assetFor 映射，动作库、动作选择器和模板缩略图均可复用；收集脚本同步增加这两项，重新收集时不会丢失映射。
- 实际数据库与本地文件核对结果：启用动作 5 项、食物 6 项，缺图 0 项，启用的虚构占位条目 0 项。

本轮未运行测试、构建或模型调用；未做浏览器验收。
