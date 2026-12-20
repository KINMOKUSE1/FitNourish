# FitNourish API

在本目录运行（Python 3.12、uv、PostgreSQL）：

```powershell
uv sync --locked
# 按 .env.example 设置 DATABASE_URL；数据库须预先创建。
uv run alembic upgrade head
uv run uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Vite 经同源 `/api` 代理访问，浏览器携带 Cookie；后端不开放凭据 CORS。写请求必须包含可信 `Origin` 和 `X-FitNourish-Request: web`。公开操作仅限注册、登录、当前身份、退出和改密。邀请、管理和业务功能不在此实现中。

默认会话在服务端 12 小时后失效，记住登录为 30 天。普通 Cookie 随浏览器会话结束，持久 Cookie 包含 Max-Age。HTTPS 请求自动设置 Secure；TLS 代理后建议 `SECURE_COOKIES=true`。HttpOnly、SameSite=Lax、私有响应 no-store。密码由 argon2-cffi 的 Argon2id 处理，数据库只保存会话令牌摘要。改密与登录按账号行锁串行执行，改密撤销所有现有会话。

导出执行契约（无需数据库环境变量或连接）：

```powershell
uv run python -m app.export_openapi
```

产物为 `backend/openapi.json`，所有操作均包含 `/api/v1` 前缀。前端从此文件生成类型。

集成测试必须显式设置 `TEST_DATABASE_URL`，数据库名以 `_test` 结尾。测试先应用 Alembic 迁移，通过 HTTPX 支持的 ASGI TestClient 直接请求公开 API，使用不同账号避免互相污染，不重置开发库。需要预建独立测试数据库。

```powershell
$env:TEST_DATABASE_URL='postgresql+psycopg://USER:PASSWORD@127.0.0.1:5432/fitnourish_test'
uv run pytest
uv run ruff check app tests migrations
uv run ruff format --check app tests migrations
uv run pyright
```

当前 Starlette 版本对 TestClient 的 HTTPX 适配器产生弃用提示；测试仍使用已锁定的 HTTPX 实际执行。后续迁移测试客户端时应保留同一 HTTP API 验收边界。

迁移 `0002` 为账号与会话添加非空 `created_at`（timestamptz），由 PostgreSQL 默认写入当前时间。`0001` 已存在的行使用 `0002` 迁移事务时刻补齐；此前未记录真实创建时间，不能将补齐值解释为历史创建时刻。
