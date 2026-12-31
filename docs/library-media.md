# 动作与食物原始素材

## 业务参考

- [Trainerize 网页自定义动作](https://help.trainerize.com/hc/en-us/articles/208689206-How-to-Add-Custom-Exercises-on-the-Web)将示范视频放在动作条目中。FitNourish 当前采用动作的两个静态位置示范，没有添加视频上传能力。
- [Trainerize 模板库编排](https://help.trainerize.com/hc/en-us/articles/208689086-How-to-Create-a-Workout-in-the-Master-Workout-Library)以库中的动作构建训练。本地模板编辑采用左侧动作库、右侧当前动作的组目标工作区。
- [Trainerize 营养记录方式](https://help.trainerize.com/hc/en-us/articles/360037291311-How-Can-Clients-Track-Their-Nutrition)区分餐食照片、热量和宏量记录。本地食物库照片仅作为视觉辨识，营养数据沿用后端每100g数值。

## 来源

共收集12个原始图片文件。
- 4张食物照片，来自Wikimedia Commons，均为CC BY-SA 4.0。
- 4组动作、每组2张示范图，作者Everkinetic，经wger发布，CC BY-SA 3.0。

完整作者、来源文件页、许可和原图URL见 frontend/public/library-media/credits.json，前端映射见 frontend/src/library/media.json。收集脚本为 scripts/collect-library-assets.py。图片保留原始文件，通过CSS适应展示区域，没有使用生成图片或竞品界面截图。

食物包括燕麦粥、糙米饭、西兰花和鸡胸肉。鸡胸肉照片带配菜，照片的食材和份量不参与营养计算。动作包括哑铃卧推、哑铃肩推、坐姿划船、站姿弯举。只有名称明确对应的条目才匹配素材，其余条目显示Lucide图标。酸奶、三文鱼及部分动作尚无本轮素材。

本次没有使用free-exercise-db的图片。其README明确区分数据Unlicense和图片权属，不能以数据许可证代替图片许可。

## 展示与范围

教练图库以图片和条目信息组成网格。动作详情提供双位置原图，食物详情展示每100g营养数据。详情中保留作者及许可链接。管理员维护能力沿用原界面，本轮未更改后端图片字段或数据模型。

原始照片文件较大，已经使用lazy loading，但本轮没有生成缩略图或进行性能测试。后续可以在保留原图的基础上增加派生缩略图。

## 手工验收

按用户要求，本轮未运行测试、构建、类型检查或自动化浏览器检查。仅阅读竞品公开资料、收集并查看素材原图、修改实现和本地提交。
