# 运行、数据与交接

## 当前可演示环境

- 源码目录：`E:\FitNourish-shadcn`；交付分支：`main`；封版标签：`v1.0.0`。
- 登录入口：<http://127.0.0.78:5178/login>；前端代理到本机 8078 API。
- 专用 PostgreSQL：`fn-shadcn-3957d78`，宿主回环端口 55478。
- 当前模拟资料覆盖 2026-12-18 至 12-31，未来安排到 2027-01-07。模拟账号业务日固定为 2026-12-31。
- 登录口令、数据库配置和私有文件留在本机 `.local`。本机私有交接目录单独保存演示账号和快照。

```powershell
pwsh -File scripts/start-shadcn.ps1
```

恢复脚本核对专用端口与容器，只启动缺少的服务，不关闭其他应用、不迁移数据库、不重新造数。业务健康检查为 `/api/v1/health`。

## 全新检出与空库

优先使用仓库根目录 `compose.yaml` 和 `infra/.env.example`：

```powershell
Copy-Item infra/.env.example .env.demo
# 填写本机数据库密码
docker compose --env-file .env.demo up -d --build --wait
docker compose --env-file .env.demo exec -T api python -m app.demo_seed --output /tmp/demo.json
New-Item -ItemType Directory -Path .local -Force | Out-Null
$json = docker compose --env-file .env.demo exec -T api cat /tmp/demo.json
[IO.File]::WriteAllText((Join-Path (Get-Location).Path '.local/demo.json'), ($json -join "`n"), [Text.UTF8Encoding]::new($false))
```

访问 `https://localhost:8443`。Caddy 使用本地 CA；可信 HTTPS／PWA 的隔离核验、配置参数及备份恢复命令见[容器演示指南](../demo.md)。`app.demo_seed` 每次创建独立五角色数据；输出文件已存在时拒绝覆盖，不清空库。

当前两周、28 名学员的丰富场景来自专用演示库，移机时使用该库和私有文件的成套快照；空库五角色初始化是另一条可重复使用的基础演示路线。两个入口的数据量和日期策略分别说明，使用时选择同一套账号与场景。

## 日期与数据规则

指定模拟账号 UUID 记录在 `.local/demo-clock.json`。固定的是业务日期，登录期限和实际创建时间继续使用真实时间。普通账号保持北京时间当日。

```powershell
python scripts/pin-demo-date.py
```

该脚本根据本机账号元数据生成日期名单，不修改已有记录。两周数据的只读检查：

```powershell
backend/.venv/Scripts/python.exe scripts/seed-student-visual-data.py --report
```

照片演示素材为插画，作用是核对上传、比较和授权；动作／食物图片来源见[媒体来源](../library-media.md)。

## 模型配置

原生后端在本机环境配置 `DEEPSEEK_API_KEY`、`DEEPSEEK_MODEL` 和超时；当前恢复脚本可读取忽略目录 `.local/deepseek.env`。容器只接收 `.env.demo` 的显式配置。界面选择真实生成才调用模型，样例不会自动冒充真实结果。

## 测试环境

浏览器回归使用独立服务、独立数据库和每次唯一的测试账号。当前本机测试入口为 `.local/frontend-validation/run-e2e.ps1`；通用执行命令与范围见[验证记录](validation.md)。组件测试采用 MSW，浏览器链路调用真实 API，互不混用结果。

## 重新采集交付截图

```powershell
pnpm --dir e2e install --frozen-lockfile
node scripts/capture-delivery.mjs
# 其他实例可显式设置：
node scripts/capture-delivery.mjs --base-url http://127.0.0.78:5178 --credentials .local/demo.json --output docs/delivery/assets
```

工具通过登录读取当前模拟场景，保存教练和学员关键界面截图，并在本机提供已有AI结果上下文时加入起草与复盘画面；逐页检查主色、页面错误和横向溢出，清单记在 `assets/screenshots.json`。截图不带密码与模型配置。

## 备份与恢复

容器演示使用 `scripts/backup-demo.ps1` 与 `scripts/restore-demo.ps1`，同时包含数据库与私有图片，并通过摘要核对。恢复选择全新项目名与独立端口，保留已有实例。

本机交接快照单独留在 `.local/delivery-private`。恢复成当前丰富模拟环境时，需一起携带数据库、私有文件、模拟日期和账号元数据；不将口令、数据库转储或私有图片上传到公开仓库或 PBL。

## 重建标准存档文档

```powershell
python -m pip install -r scripts/requirements-delivery.txt
python scripts/build-delivery-report.py
```

工具默认使用 `docs/delivery/template/考核存档模板.docx`，也可通过 `--template` 指定教师提供的新模板。正文在 `project-report.md`；当前最终DOCX和PDF已一起提供。重新生成后用Word核对分页并导出PDF，再刷新交付校验清单。

## 收集统一CI证据

```powershell
python scripts/collect-ci-evidence.py <成功的运行编号>
```

工具核对整轮任务全部成功，再读取API与组件JUnit、生产浏览器JSON和PWA结果，更新本目录的verification.json。测试状态、用例名称、源码提交和CI链接集中保存，原始报告由GitHub Actions提供。
