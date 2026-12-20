# FitNourish · Reconstruct

目前实现范围为 #48：邮箱注册、登录、退出、改密和固定角色入口。其余业务接口仍为设计草案。界面先采用基础组件，后续继续打磨视觉与交互；临时原型仅供参考。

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
