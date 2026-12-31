# FitNourish · Reconstruct

FitNourish 将训练、营养和阶段进展放在同一段指导关系中。教练在电脑上比较学员执行情况，进入某位学员的工作区调整计划、查看记录或回复反馈。学员在手机上从「今天」开始训练、记录一餐或查看进度。管理员单独管理账号、关系状态和公共资源。真实 AI 与显式样例分开验收。

### 体验新版界面

1. 教练打开工作台，筛选训练有缺口或饮食记录不齐的学员。姓名进入档案，进度条进入逐日对比，计划入口通往独立的训练和营养草稿。工作台按页统计，历史完成率只计算到昨天。切换学员详情再回到工作台会保留筛选，离开账号后清空。
2. 学员在另一个浏览器会话打开「今天」。日期下的橙色短线代表训练，蓝色短线代表饮食。训练中可直接按目标完成当前一组，也可填写实际值后保存。饮食按计划填写后仍需核对实际食物、克数并保存。计划内容不会自动记成实绩。
3. 双方可在进度页切换 7 天和 30 天，点日期查看当天明细。消息页区分私聊和具体记录的反馈。手机底部是常用入口，左上角菜单可访问身体数据、照片、档案、公共库与账号操作。

[研究记录与商业产品实图索引](docs/interface-research.md) · [界面与交互说明](docs/interface-guide.md)

推荐从[本机完整演示](docs/demo.md)建立独立容器环境、初始化可重建的五角色虚构数据并运行核心流程。[23项验收表](docs/acceptance.md)列出实际测试、证据及未实测环境，最终独立CI结论见规格#47与任务#65。原生开发方式保留如下。

学员从首页进入身体测量与阶段目标，教练从学员档案进入只读测量页。三个角色的首页均可进入公共库；管理员可维护条目和查看版本。可选的虚构教学资源在迁移后运行 `uv run --directory backend python -m app.library.seed` 初始化，重复运行不会覆盖已编辑内容。详见 [#52–#54 实施记录](docs/implementation/52-54-foundations.md)。

教练从学员档案进入计划工作区，保存训练或营养草稿、预览并明确确认交付。私人训练模板可复制到同日两次训练；营养日复制后独立编辑。学员从首页进入周历查看计划与交付时档案快照。详见 [#55–#56 实施记录](docs/implementation/55-56-plans.md)。

学员可从周历开始训练、逐组保存、刷新续练、部分结束和纠错，也可无教练自主训练。饮食按实际克数覆盖保存，区分未记录和明确未进食，支持加餐、补录、删除与当日记录齐全确认。日历同时列出按实际日期归属的个人记录，计划值不充当实绩。详见 [#57–#58 实施记录](docs/implementation/57-58-records.md)。

教练可在已交付版本页复制成新草稿，预览截断任务并从指定日替换同类版本；当天该类别已开始时最早次日起调整。版本页可预览并确认停止未来安排，保留实绩与历史，不自动恢复更早版本。详见 [#59 实施记录](docs/implementation/59-plan-lifecycle.md)。

学员从首页进入进度照片，选择拍摄日期与正／侧／背面，比较两日同角度；教练从学员档案查看获准照片。早于当前指导关系的补录及历史照片默认私有，需逐张授权，可随时撤回。详情见 [#62 实施记录](docs/implementation/62-photos.md)。

双方从记录详情展开训练／饮食反馈，从消息页分别处理反馈和私聊未读。教练从学员档案、学员从我的教练打开私聊；发送失败保留输入，关系结束后原私聊只读，原反馈仅学员保留。误录删除排除实际值，仍可从收件箱查看反馈占位。详见 [#60 实施记录](docs/implementation/60-messages.md)。

## Windows PowerShell 本地运行

需要 Python 3.12、uv、Node.js、pnpm、本地 Chrome（也支持 Edge）和 PostgreSQL。以下命令从仓库根目录执行。PostgreSQL 必须使用此项目独立的开发库；API 测试另用名称以 `_test` 结尾的独立库，不能指向已有业务库。

如果本地尚无 PostgreSQL，可选用 Docker 创建全新的开发环境（凭据仅用于本地演示；卷保留数据库，重复启动不会清空数据）：

```powershell
docker run --name fitnourish48-postgres -e POSTGRES_USER=fn48 -e POSTGRES_PASSWORD=YOUR_LOCAL_PASSWORD -e POSTGRES_DB=fn48 -p 127.0.0.1:55448:5432 -v fitnourish48-postgres:/var/lib/postgresql/data -d postgres:17
# 等待 pg_isready 显示 accepting connections 后再创建测试库
docker exec fitnourish48-postgres pg_isready -h 127.0.0.1 -U fn48 -d fn48
docker exec fitnourish48-postgres createdb -U fn48 fn48_test
```

此示例只用于新建本地环境，名称或端口已被占用时先检查现有用途。连接串使用 `fn48:YOUR_LOCAL_PASSWORD`。之后可用 `docker start fitnourish48-postgres` 恢复容器。开发库、API 测试库与浏览器测试创建的虚构账号均保留在卷中；测试不会清空整个数据库。删除容器也不会删除命名卷。
先创建数据库并替换连接串中的本地凭据，然后启动后端：

```powershell
$env:DATABASE_URL = 'postgresql+psycopg://USER:PASSWORD@127.0.0.1:55448/fn48'
uv sync --project backend --locked
Push-Location backend
uv run alembic upgrade head
uv run uvicorn app.main:app --host 127.0.0.1 --port 8000
Pop-Location
```

在另一个终端启动前端（Vite 将 `/api/v1` 代理到真实后端）：

```powershell
pnpm --dir frontend install --frozen-lockfile
pnpm --dir frontend dev
```

访问 <http://127.0.0.1:5173/register>。自行注册教练与学员，登录后分别进入 `/coach` 与 `/student`。

## 验收

API 测试会迁移专用测试库，运行前务必核对库名：

```powershell
$env:TEST_DATABASE_URL = 'postgresql+psycopg://USER:PASSWORD@127.0.0.1:55448/fn48_test'
Push-Location backend
uv run pytest
Pop-Location
Push-Location backend
uv run python -m app.export_openapi
Pop-Location
pnpm --dir frontend generate:api
pnpm --dir frontend typecheck
pnpm --dir frontend test
pnpm --dir frontend build
pnpm --dir e2e install --frozen-lockfile
pnpm --dir e2e typecheck
pnpm --dir e2e test
```

浏览器验收需要上述前后端持续运行，并连接真实 PostgreSQL。可用 `$env:E2E_CHANNEL = 'msedge'` 改用已安装的 Edge，或用 `E2E_BASE_URL` 指定验收地址。浏览器测试会创建唯一的虚构邮箱，结果写入 `e2e/playwright-report`，失败追踪写入 `e2e/test-results`，均不提交 Git。

## 管理员与指导关系

管理员通过本地命令预置，命令会提示输入并确认密码，不提供默认口令。先使用开发库连接并在 backend 目录执行。

```powershell
uv run python -m app.bootstrap_admin --email admin@example.com
```

同一邮箱再次执行会拒绝，不覆盖已有账号。登录后可进入 `/admin/accounts` 管理账号状态和重置临时凭据，`/admin/relationships` 只展示关系摘要。临时凭据首次登录只能改密或退出，新密码须不同于临时凭据。

教练在 `/coach/profile` 完善公开介绍，在 `/coach/invitations` 生成单次邀请，学员通过链接注册或登录后确认。邀请码放在 URL fragment，服务端只保存摘要。双向解除、换教练、通知及已读状态均已接通。

`FN_API_TARGET` 控制 Vite 代理目标，默认 `http://127.0.0.1:8000`。自定义前端端口时，后端 `TRUSTED_ORIGINS` 也需包含实际浏览器来源，使用 JSON 数组配置。接口修改后重新导出 OpenAPI 并生成前端类型，不能手工维护生成文件。

浏览器测试使用真实开发服务和虚构账号，会通过本地预置命令创建独立测试管理员。运行时保留指向专用开发库的 `DATABASE_URL`，API 测试另用 `TEST_DATABASE_URL`。管理员夹具从标准输入传递随机凭据，不写入源码或命令参数。可用 `E2E_BACKEND_PYTHON` 指定其他后端 Python 路径。

本轮来源比较、验证证据与审查结论见 [整合记录](docs/implementation/49-50-integration.md)。

基础 GitHub Actions 的检查范围、触发规则、失败摘要和 Agent 排错顺序见 [持续集成](docs/ci.md)。本地提交不会触发云端检查。用户已永久授权仓库常规推送，创建 PR 和部署仍需单独授权。

## 学员档案

学员从首页进入 `/student/profile`，按五组填写和保存，退出后可续填。首页和档案分别显示训练、营养资料缺项。教练从学员名单只读查看当前学员档案，发送修改建议，学员从通知返回对应步骤自行填写。私人备注独立保存，仅原作者可见，换教练或重新绑定不会带入新关系。

档案中的身体数值生成测量记录，留空不删除已有测量。独立历史测量管理与阶段目标由 #52 实现，可选头像已在私有文件基础上实现，支持双端资料上传、替换和清除，详见 [#67 实施记录](docs/implementation/67-avatars.md)。当前字段、权限和验收范围见 [#51 实施记录](docs/implementation/51-profiles.md)。

## 私有照片文件

后端默认将规范化完整分辨率图片和 320 px 缩略图存放于 `backend/.private-files`，不由静态服务暴露。可用 `PRIVATE_FILES_DIR` 指定独立绝对目录；备份与恢复必须同时包含 PostgreSQL 元数据及此目录。接口不返回磁盘路径，两种尺寸均逐次检查会话、所有权与当前关系授权，响应禁止缓存。上传支持静态 JPEG、PNG、WebP，文件上限 10 MiB、2400 万像素；每日每角度保留一张，替换先删除原图。照片属于私人数据，不提交到 Git。

## 训练与营养进度

学员首页与教练学员档案均可进入进度比较，切换7／30日；今天单列，历史统计只包含已结束日期。计划完成率、实际训练量、饮食记录齐全率和各营养指标达标率分别呈现，无计划或无可比较样本时不虚构百分比。可进入实际训练／饮食历史，并按动作筛选训练。口径、权限和验证见 [#61 实施记录](docs/implementation/61-progress.md)。

头像与进度照片使用同一私有文件目录和备份范围，元数据与权限独立。头像不计档案完成度，也不进入单张进度照片授权。学员头像随当前档案共享，教练头像仅向本人、当前学员及持有效邀请的已登录学员展示；管理员不读取头像。

## AI辅助草稿

在教练草稿页展开“AI 辅助起草与修改”，选定允许使用的资源并预览必要资料，再明确授权本次发送。真实模式读取后端环境的DEEPSEEK_API_KEY，默认DeepSeek兼容地址与deepseek-flash，参数见backend/.env.example；密钥不要放在前端或提交到Git。没有配置时可以继续手工编辑，或显式选择标注的预制样例。

建议会独立保存；审核冲突、原内容和改动后，明确采纳才进入私人草稿，随后仍需单独预览和确认交付。刷新可经URL中的建议标识恢复。结构错误、超时、旧输入、资料未核实与无效引用均保留手工稿。真实两类生成、改期及与样例的区别见 [#63 实施记录](docs/implementation/63-ai-drafts.md)。
