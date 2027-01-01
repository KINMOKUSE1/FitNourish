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
