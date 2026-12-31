# 品牌与双端检查账号

本次使用用户提供的 FitNourish 标志原图，保留橙红图形和白色斜体字标。图片为 158×51 PNG，本次未绘制新的字标，也未生成矢量版本。文件为 frontend/public/brand/fitnourish.png。普通侧栏显示完整标志，收起侧栏仅显示图形部分。登录页与学员共享顶栏复用同一 React 品牌组件。

参考网站为 [Porsche Motorsport](https://racing.porsche.com/en-MY?cs_redirect=1)。通过读取官方 HTML 核对到 body 背景 #010205 和浅色 #FBFCFF。保留 FitNourish 原图的底色 #182130，应用于侧栏与学员顶栏。Porsche 的近黑色用于教练顶栏和登录页。数据区采用浅色，避免表格和表单进入未完成的全站暗色主题。没有使用 Porsche 的标志、图片或字体。

计划页标题改为 Noto Sans SC 粗体，并移除了仅用于上一版标题试验的 Noto Serif SC 依赖。导航当前项采用细橙红边线与文字高亮，交互组件继续复用 shadcn、Radix 与 Lucide。

## 本机账号

登录地址为 http://127.0.0.78:5178/login。服务恢复方式沿用 scripts/start-shadcn.ps1。

本次复用当前独立演示环境中的教练甲和“虚构学员小明”，保留已交付的训练与营养计划、历史记录与测量数据，避免新建两个没有联调数据的空账号。已通过登录表单分别登录，核对 /me 角色和完整分页的指导关系，确认二者仍处于同一条有效关系。账号信息保存在本机忽略文件 .local/review-accounts.json，没有提交凭据。

教练登录后，从名单进入“虚构学员小明”。学员登录后进入自己的首页。比较双端时可使用两个独立浏览器配置，或普通窗口与隐私窗口，避免同源登录 Cookie 互相覆盖。本项目没有双角色在同一 Cookie 会话内同时登录的能力。

## 检查记录

保留了 1440×900、1366×768、1920×1080 的教练计划页截图，文件名为 brand-plans.png。三种尺寸均无整页横向溢出。1440 另有 brand-compact.png、brand-login.png、student-review.png。截图保存在 .local/coach-对应宽度，不进入 Git。

本轮只调整共享品牌与外框，学员端主体仍为原有实现。既有计划、记录和权限规则均保持不变。生产构建仍存在较大 JavaScript 分包警告。
