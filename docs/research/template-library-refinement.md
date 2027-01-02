# 模板与资料库局部修订

## 私人训练模板

- 列表复用既有动作缩略图和真实 exerciseReferences：每张模板展示最多三个动作图、动作名称摘要、真实动作数与组数。无图动作使用既有 Lucide Dumbbell 占位，不制造不存在的动作素材或预计时长。
- 主体点击进入编辑；编辑、删除复用已有 shadcn DropdownMenu，移除每卡两个长期并排的大按钮。新建入口与标题同一行。
- 编辑器继续使用现有 shadcn Dialog、Input、Table、Button，交付及修订冲突处理代码保留。弹窗固定在视口范围内，标题、名称、保存固定；动作库与组目标表分别内部滚动。
- 布局参照当前研究中的 [Trainerize Workout Builder](https://help.trainerize.com/hc/en-us/articles/208689086-How-to-Create-a-Workout-in-the-Master-Workout-Library)，以选材区与编排区承载连续操作。
- 新样式集中于 frontend/src/plans/templates.css，由主 Agent 统一加入样式入口，没有在组件中提前导入 CSS 层。

按用户约定，未运行测试、构建、typecheck 或自动化视觉检查，页面由用户手工查看。

## 食物库与动作库页头

移除 FITNOURISH LIBRARY 英文眉题，标题与搜索、分类控件处于同一紧凑行。标题使用既有领域图标，搜索控件收为 32px 高，标题区下方间距从 28px 收到 16px。只改浏览页头，不改变图片卡片、条目详情、接口及权限；两种资料库共用 LibraryBrowse 和相同局部样式。新 CSS 为 frontend/src/library/library-browse.css，由主 Agent 统一导入。主内容顶部原有 utility padding 的修正由主 Agent 在 Workspace 仅针对 library 路由处理。
