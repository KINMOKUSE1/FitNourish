# MVP1 测试说明

测试日期为 2026-12-09。交叉验收结论由验收方填写 docs/week11/mvp1-acceptance.md。

## 运行方式

后端需要 Java 17。Windows 在项目根目录运行：

~~~powershell
.\backend-test.cmd
~~~

仅运行账号权限八条：

~~~powershell
.\mvnw.cmd -B "-Dtest=AuthAccountTest" test
~~~

测试采用独立 H2 内存数据库，不读取演示文件库。完整结果在 target/surefire-reports/；本次保留文本证据于 test-evidence/backend/。

前端需要 Node.js 22 和 Chromium。在 Ubuntu/WSL 项目根目录运行：

~~~bash
export CHROMIUM_PATH=/path/to/chromium
node --test tests/frontend/*.test.mjs
~~~

CHROMIUM_PATH 指向实际安装的 Chromium 可执行文件。当前机器的浏览器缓存路径可由 tests/frontend/support/cdp.mjs 自动检测。前端测试使用契约替身，覆盖页面行为和 HTTP 客户端。真实后端联动还需启动服务后按演示脚本检查。

## AC-01 对照

| AC | 自动化断言 |
| --- | --- |
| AC-01-01 | 正确登录创建学员会话，前端只显示对应角色入口 |
| AC-01-02 | 退出后旧 token 请求记录返回 401，前端清理会话并显示登录 |
| AC-01-03 | 密码错误和账号不存在返回同样错误文案，均不产生 token |
| AC-01-04 | 未认证请求训练业务接口返回 401，响应无业务字段 |
| AC-01-05 | 学员请求发布返回 403，计划状态不变 |
| AC-01-06 | 无指导关系教练读取档案与记录返回 403，响应无私人字段 |
| AC-01-07 | 管理员读私人执行记录、反馈返回 403，无正文及体重 |
| AC-01-08 | 管理员停用账号后，新登录受拒，已有 token 失效 |

后端文件为 src/test/java/com/fitnourish/auth/AuthAccountTest.java，前端对应 ac.e2e.test.mjs、nav.test.mjs、api.test.mjs。

## 其余核心场景

后端还覆盖基础管理、档案及指导关系、AI 模拟草稿限制、训练发布、饮食发布、执行记录、反馈、进度、演示数据重置、并发发布和人工完整闭环。前端覆盖九模块页面渲染及关键表单。完整测试类及计数见 test-evidence/backend/。

真实 AI 服务尚未接入。当前结果用于本地 MVP1 演示检查，MySQL 迁移及完整故障注入恢复仍待验证。

## 本次复跑结果

- 后端执行 backend-test.cmd，87 项，失败 0，错误 0，跳过 0。
- 前端执行 node --test tests/frontend/*.test.mjs，13 项，失败 0，跳过 0。
- 静态页面与后端同源部署，浏览器已实际打开登录页及教练工作台。
