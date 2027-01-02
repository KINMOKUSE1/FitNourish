# 消息中心修订

## 范围与组件来源

只为教练端消息中心和其会话路由增加新的聊天工作区。学生会话页、其他页面的记录反馈抽屉继续使用原 messages/Thread.tsx，其界面和行为未改动。

复用 shadcn new-york-v4 官方 [Message](https://ui.shadcn.com/docs/components/radix/message)、[Bubble](https://ui.shadcn.com/docs/components/radix/bubble)、ScrollArea 和 InputGroup 源码；InputGroup 的 registry 别名改为本地已有 Button/Input/Textarea。没有自画气泡，没有新增图表或即时通讯服务。组件来源为 https://github.com/shadcn-ui/ui/tree/main/apps/v4/registry/new-york-v4/ui 。

## 工作区

Workspace 只对 messages/conversations 两类路由启用视口高、零外边距、最小高度为零和 overflow-hidden。保留顶部面包屑、日期、侧栏及账号入口。其他页面继续使用原有外边距和高度。

- 左侧固定头部放标题、新建、搜索和分类，列表内部滚动。
- 右侧固定学员身份和原记录摘要；消息流内部滚动，输入区始终在底部。
- 外层页面不滚动，输入区不随长消息记录消失。
- 列表行缩为姓名/时间、消息预览两行；图标和记录名称区分私聊、训练反馈和饮食反馈。
- 原记录摘要直接读取现有训练或饮食 API，展示日期、实际组数/容量或能量，不编造记录字段。
- 气泡按同一发送者的邻近消息分组，日期独立分隔，时间简化到时分；完整时间可悬停查看。
- Enter 发送，Shift+Enter 换行，中文输入法组合期间不发送；发送中保留原稿并禁止重复提交，失败可用同一消息幂等 ID 重试。
- 默认载入最近 100 条，向上可取较早记录；保留阅读位置，只有跟随底部或自己发送时滚到最新。已读推进限于可见窗口处于底部且文档可见。
- 会话失去权限时隐藏内容，结束或移除后的写权限仍由现有接口决定。

## 演示数据

scripts/seed-message-review.py 使用运行中的本地 API，目标固定为该工作区的独立数据库端口 55478 和 API 8078。账户限定为 demo.json / review-population.json 中的虚构账号白名单，域名必须为 example.com。临时会话完成后撤销，不重置用户密码，不撤销其他会话。

新增 89 条消息，覆盖 8 位学员、15 个私聊/训练反馈/饮食反馈场景。脚本以确定性 clientMessageId 与 .local/review-messages.json 留存去重；只调整自己新增消息的演示时间，不改旧消息或业务规则。没有添加虚构附件、已读回执或不存在的权限。

## 交付状态

本次完成源码、官方组件引入和本地演示消息写入。按用户要求，未运行测试、构建、类型检查或自动化浏览器检查。实际画面由用户手工查看。
