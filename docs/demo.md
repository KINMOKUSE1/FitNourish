# 本机演示与复现

本页从仓库根目录执行，使用 Docker Desktop 的 Linux 容器。数据库、私有图片和 Caddy 状态使用独立命名卷。已有 Windows 原生开发环境仍按 [README](../README.md)运行；容器演示采用生产前端构建和同源 FastAPI。

`.gitattributes`固定Shell脚本为LF，避免Windows检出时的CRLF破坏Linux镜像入口。

## 建立演示环境

首次复制配置并设置本机演示密码；使用不含 URL 保留字符的长随机密码。示例配置没有模型密钥，默认演示显式选择样例。

```powershell
if (-not (Test-Path .env.demo)) { Copy-Item infra/.env.example .env.demo }
# 编辑 .env.demo 的 POSTGRES_PASSWORD，然后：
docker compose --env-file .env.demo build
docker compose --env-file .env.demo up -d --wait
docker compose --env-file .env.demo ps
```

浏览地址为 `https://localhost:8443`，可用 `DEMO_HTTPS_PORT` 改端口。Caddy 使用本地 CA；本次没有向 Windows 信任库安装证书。真实可信 HTTPS 安装验证采用下方隔离浏览器方法。API 与 PostgreSQL 不发布宿主机端口。`/api/v1/health` 实际检查数据库，只返回就绪状态；本次验证过数据库停止时503、恢复后200。

容器只接收 `.env.demo` 中显式配置的模型凭据，原生开发的 `backend/.env` 不会打入镜像或自动复制。需要真实模型时在本机后端配置密钥；所有测试和默认演示均可使用已标识的样例。构建需要访问镜像和依赖仓库；如本机需要代理，在当前终端配置进程环境，不写入镜像或全局系统配置。

## 重建虚构数据

```powershell
docker compose --env-file .env.demo exec -T api python -m app.demo_seed --output /tmp/demo.json
New-Item -ItemType Directory -Path .local -Force | Out-Null
$json = docker compose --env-file .env.demo exec -T api cat /tmp/demo.json
[IO.File]::WriteAllText((Join-Path (Get-Location).Path '.local/demo.json'), ($json -join "`n"), [Text.UTF8Encoding]::new($false))
```

本地 `.local/demo.json` 含本次虚构管理员、教练甲/乙、学员和无关学员的登录资料及演示标识，不提交到Git。脚本使用每次独立的账号和资源，不清空数据库、不覆盖已有账号；输出已存在时在创建数据前拒绝。Docker Desktop 对 tmpfs 的 `docker cp` 在本机未能读取该文件，以上通过 `exec cat` 保存 UTF-8 文本。

初始化在独立 CLI 进程中控制业务时钟，用公开 HTTP 流程建立近期历史，运行中的 API 没有改时或造数入口。记录的业务日期相对演示日，创建时间为实际造数时间。样例包含80→76kg及其间补录78kg、70kg目标40%、旧计划80kg快照；过去三次应练两次完整及一次部分，完成率66.7%；部分训练40kg×10+45kg×8=760kg；示例食物200g计划、150g实绩=180kcal；历史营养1/2记录齐全、1/1达标，以及今天与未来的两类安排。绿色示例图片为程序生成的虚构材料。

教练甲可从学员档案进入进度、日历、计划和沟通。阶段复盘样例经确认只转私人空草稿，再补齐内容、预览和明确交付。教练乙的邀请可用于演示换教练，旧计划及私聊按[权限矩阵](acceptance.md)核对。完整自动主线使用同一初始化入口，每次创建独立账号，见 `e2e/acceptance.spec.ts`。

原生环境也可运行 `uv run --directory backend python -m app.demo_seed --output ../.local/demo-native.json`，使用当前明确配置的开发数据库。旧演示结果不会自动删除。

## 可信 HTTPS 与独立窗口

```powershell
./scripts/verify-pwa.ps1 -EnvFile .env.demo -ProjectName fitnourish-demo
```

该命令只在临时 Debian/Chrome 容器内信任本次公开 CA，使用 Xvfb 的真实有窗口 Chrome 安装并启动 PWA，检查 `display-mode: standalone`、TLS、登录退出、401及私人缓存。`--init` 负责正确处理 Xvfb 的启动信号。证据包括实际浏览器版本、清单、安装状态、TLS和截图，不忽略证书错误，不修改宿主机证书或用户浏览器。

已实测 Linux Chrome159；Windows 原生安装、真实 Android/iOS 安装未实测。390×844为 Windows Chrome响应式视口验证。应用没有离线写入和私人 API/图片持久缓存，不承诺离线业务操作。安装依据见 [Chrome清单说明](https://developer.chrome.com/docs/lighthouse/pwa/installable-manifest)、[PWA调试协议](https://chromedevtools.github.io/devtools-protocol/tot/PWA/)及[Caddy本地TLS](https://caddyserver.com/docs/caddyfile/directives/tls)。

## 备份与恢复

```powershell
./scripts/backup-demo.ps1 -EnvFile .env.demo -ProjectName fitnourish-demo
# 复制配置到 .env.restore 并将 DEMO_HTTPS_PORT 改为8444，再恢复到全新项目名：
./scripts/restore-demo.ps1 -Backup .local/backups/<备份目录> -EnvFile .env.restore -ProjectName fitnourish-restored
```

备份短暂停止指定演示API以固定写入，保存 PostgreSQL custom dump、私有文件tar和校验摘要，随后恢复原运行状态。恢复只接受尚无容器的新项目，再检查空库和空私有目录；不会清理或覆盖既有目标。校验失败或部分恢复失败时保留现场。恢复环境使用独立卷和端口。

本次已在第二套全新环境恢复，重新登录并通过公开接口核对76kg当前值、80kg计划快照、40%目标、66.7%训练、1/2营养齐全、180kcal实绩与私有原图哈希一致。脚本拒绝再次覆盖已恢复项目。备份含私人数据，应保留在本机受控目录；CI只上传无凭据摘要，不上传数据库、演示登录文件或浏览器用户目录。
