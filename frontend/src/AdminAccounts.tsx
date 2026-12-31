import { useEffect, useState } from "react";
import { useQuery, type QueryClient } from "@tanstack/react-query";
import { Link, useLoaderData, useNavigate } from "react-router";
import { api, type Identity } from "./api";
import type { components } from "./api.generated";
import { Button, Input } from "./ui";

type Account = components["schemas"]["AdminAccount"];
type Filters = {
  q: string;
  role: Account["role"] | "";
  status: "active" | "disabled" | "";
};
const roles = { coach: "教练", student: "学员", admin: "管理员" };
const writeIntent = {
  params: { header: { "X-FitNourish-Request": "web" as const } },
};
const errors: Record<string, string> = {
  ACCOUNT_NOT_FOUND: "账号不存在，请重新查询。",
  CANNOT_DISABLE_SELF: "不能禁用当前管理员账号。",
  FORBIDDEN: "当前账号无权进行此操作。",
};

export function AdminAccountsPage({ cache }: { cache: QueryClient }) {
  const me = useLoaderData<Identity>();
  return <AdminAccounts key={me.id} me={me} cache={cache} />;
}

function AdminAccounts({ me, cache }: { me: Identity; cache: QueryClient }) {
  const navigate = useNavigate();
  const blank: Filters = { q: "", role: "", status: "" };
  const [draft, setDraft] = useState<Filters>(blank);
  const [filters, setFilters] = useState(draft);
  const [cursor, setCursor] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [temporary, setTemporary] = useState<{
    email: string;
    value: string;
  }>();
  const accounts = useQuery({
    queryKey: ["admin-accounts", me.id, filters, cursor],
    queryFn: async ({ signal }) => {
      const response = await api.GET("/api/v1/admin/accounts", {
        signal,
        params: {
          query: {
            q: filters.q,
            role: filters.role || undefined,
            status: filters.status || undefined,
            cursor,
          },
        },
      });
      if (response.error) throw new Error(response.error.code);
      return response.data;
    },
  });
  useEffect(() => {
    if (accounts.error?.message === "SESSION_EXPIRED") {
      cache.clear();
      navigate("/login", { replace: true });
    }
    if (accounts.error?.message === "PASSWORD_CHANGE_REQUIRED") {
      cache.clear();
      navigate("/password", { replace: true });
    }
  }, [accounts.error, cache, navigate]);

  async function changeStatus(account: Account) {
    const disabled = !account.disabledAt;
    if (
      !window.confirm(
        `${disabled ? "禁用" : "恢复"} ${account.email}？${
          disabled ? "所有已登录会话将立即失效。" : "恢复后需要重新登录。"
        }`,
      )
    )
      return;
    setBusy(true);
    setMessage("");
    setNotice("");
    try {
      const result = await api.PATCH(
        "/api/v1/admin/accounts/{account_id}/status",
        {
          params: {
            ...writeIntent.params,
            path: { account_id: account.id },
          },
          body: { disabled },
        },
      );
      if (result.error) {
        handleError(result.error.code);
        return;
      }
      await cache.invalidateQueries({ queryKey: ["admin-accounts", me.id] });
      setNotice(
        disabled ? "账号已禁用，所有会话已撤销。" : "账号已恢复，请重新登录。",
      );
    } catch {
      setMessage("无法连接服务，请重试。");
    } finally {
      setBusy(false);
    }
  }

  async function resetCredential(account: Account) {
    if (
      !window.confirm(
        `重置 ${account.email} 的凭据？原密码和所有会话将立即失效。临时凭据仅显示一次。`,
      )
    )
      return;
    setBusy(true);
    setMessage("");
    setNotice("");
    setTemporary(undefined);
    try {
      const result = await api.POST(
        "/api/v1/admin/accounts/{account_id}/password-reset",
        {
          params: { ...writeIntent.params, path: { account_id: account.id } },
        },
      );
      if (result.error) {
        handleError(result.error.code);
        return;
      }
      setTemporary({
        email: account.email,
        value: result.data.temporaryCredential,
      });
      await cache.invalidateQueries({ queryKey: ["admin-accounts", me.id] });
    } catch {
      setMessage(
        "无法确认重置结果。请重新查询账号，需要时重新重置并只使用最新凭据。",
      );
    } finally {
      setBusy(false);
    }
  }

  function handleError(code: string) {
    if (code === "SESSION_EXPIRED" || code === "PASSWORD_CHANGE_REQUIRED") {
      cache.clear();
      navigate(code === "SESSION_EXPIRED" ? "/login" : "/password", {
        replace: true,
      });
      return;
    }
    setMessage(errors[code] ?? "操作失败，请重试。");
  }

  return (
    <section className="card admin-accounts">
      <h1>账号管理</h1>
      <p>仅管理账号状态与凭据，不展示私人内容。</p>
      <p>
        <Link to="/admin">返回管理员首页</Link>
      </p>
      {message && <p role="alert">{message}</p>}
      {notice && <p role="status">{notice}</p>}
      {temporary && (
        <section className="temporary-credential" aria-label="重置结果">
          <h2>{temporary.email}</h2>
          <p>
            临时凭据仅在此显示，首次登录必须修改密码。请安全交给账号本人，离开后无法再次查看。
          </p>
          <Input
            id="temporary-credential"
            label="临时凭据"
            readOnly
            value={temporary.value}
            autoComplete="off"
            onFocus={(event) => event.target.select()}
          />
          <Button onClick={() => setTemporary(undefined)}>
            已安全保存，隐藏凭据
          </Button>
        </section>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setCursor(undefined);
          setFilters({ ...draft, q: draft.q.trim() });
        }}
      >
        <Input
          id="account-search"
          label="搜索邮箱"
          value={draft.q}
          onChange={(event) => setDraft({ ...draft, q: event.target.value })}
        />
        <div className="field">
          <label htmlFor="account-role">角色</label>
          <select
            id="account-role"
            value={draft.role}
            onChange={(event) =>
              setDraft({
                ...draft,
                role: event.target.value as Filters["role"],
              })
            }
          >
            <option value="">全部角色</option>
            <option value="coach">教练</option>
            <option value="student">学员</option>
            <option value="admin">管理员</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="account-status">状态</label>
          <select
            id="account-status"
            value={draft.status}
            onChange={(event) =>
              setDraft({
                ...draft,
                status: event.target.value as Filters["status"],
              })
            }
          >
            <option value="">全部状态</option>
            <option value="active">正常</option>
            <option value="disabled">已禁用</option>
          </select>
        </div>
        <Button className="secondary">查询账号</Button>
      </form>
      {accounts.isPending && <p role="status">正在加载账号…</p>}
      {accounts.isError && (
        <div role="alert">
          无法加载账号，请重试。
          <Button onClick={() => void accounts.refetch()}>重新加载</Button>
        </div>
      )}
      {accounts.data && (
        <>
          <div className="line results">
            <span>
              本页 {accounts.data.items.length} 个账号
              {filters.q && " · " + filters.q}
              {filters.role && " · " + roles[filters.role]}
              {filters.status &&
                (filters.status === "active" ? " · 正常" : " · 已禁用")}
            </span>
            {(filters.q || filters.role || filters.status) && (
              <Button
                className="quiet"
                onClick={() => {
                  setCursor(undefined);
                  setFilters(blank);
                  setDraft(blank);
                }}
              >
                清空筛选
              </Button>
            )}
          </div>
          {accounts.data.items.length === 0 ? (
            <p>没有符合条件的账号。</p>
          ) : (
            <div className="account-table">
              <table>
                <caption>账号列表</caption>
                <thead>
                  <tr>
                    <th>邮箱</th>
                    <th>角色</th>
                    <th>状态</th>
                    <th>凭据</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.data.items.map((account) => (
                    <tr key={account.id}>
                      <td>{account.email}</td>
                      <td>{roles[account.role]}</td>
                      <td>
                        <span
                          className={
                            account.disabledAt
                              ? "disabled-state"
                              : "active-state"
                          }
                        >
                          {account.disabledAt ? "已禁用" : "正常"}
                        </span>
                      </td>
                      <td>
                        {account.mustChangePassword ? "待改密" : "正常凭据"}
                      </td>
                      <td>
                        <Button
                          disabled={busy || account.id === me.id}
                          className={
                            account.disabledAt ? "secondary" : "danger"
                          }
                          onClick={() => void changeStatus(account)}
                        >
                          {account.disabledAt ? "恢复" : "禁用"}
                        </Button>{" "}
                        <Button
                          disabled={busy || account.id === me.id}
                          className="secondary"
                          onClick={() => void resetCredential(account)}
                        >
                          重置凭据
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="actions">
            {cursor && (
              <Button
                className="secondary"
                onClick={() => setCursor(undefined)}
              >
                返回第一页
              </Button>
            )}
            {accounts.data.nextCursor && (
              <Button
                className="secondary"
                onClick={() => setCursor(accounts.data.nextCursor ?? undefined)}
              >
                下一页
              </Button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
