import { Ellipsis, NotebookPen, FileUser, Eye, UserRound } from "lucide-react";
import { Initial, InviteLink, NameSearch, Track } from "./Studio";
import { profileQuery } from "./private-queries";
import { useEffect, useState } from "react";
import {
  useQueries,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { Link, useLoaderData, useLocation, useNavigate } from "react-router";
import { api, type Identity, type ApiError } from "./api";
import type { components } from "./api.generated";
import { Input, Button } from "./ui";
import { OpenConversation } from "./messages/Entry";
import { Avatar, InviteAvatar } from "./avatars/Avatar";
const write = {
  params: { header: { "X-FitNourish-Request": "web" as const } },
};
const home = (me: Identity) => `/${me.role}`;
const messages: Record<string, string> = {
  INVITATION_INVALID: "邀请已失效、被撤销或已使用，请向教练索取新邀请。",
  RELATIONSHIP_CHANGED: "指导关系已经变化，请重新预览并确认。",
  PROFILE_INCOMPLETE: "请先完善教练公开资料。",
  RESOURCE_NOT_FOUND: "内容不存在或已无权访问。",
  KEY_REUSED: "请求内容已变化，请重新预览。",
};
class RequestFailure extends Error {
  code: string;
  constructor(error: ApiError) {
    super(messages[error.code] ?? error.message);
    this.code = error.code;
  }
}
function checked<T>(r: { data?: T; error?: ApiError }): T {
  if (r.error) throw new RequestFailure(r.error);
  return r.data as T;
}
function useAction() {
  const cache = useQueryClient();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return {
    error,
    busy,
    run: async (action: () => Promise<void>) => {
      setError("");
      setBusy(true);
      try {
        await action();
      } catch (e) {
        if (
          e instanceof RequestFailure &&
          ["SESSION_EXPIRED", "PASSWORD_CHANGE_REQUIRED"].includes(e.code)
        ) {
          cache.clear();
          navigate(e.code === "SESSION_EXPIRED" ? "/login" : "/password", {
            replace: true,
          });
        } else
          setError(e instanceof Error ? e.message : "无法连接服务，请重试。");
      } finally {
        setBusy(false);
      }
    },
  };
}
function Notice({ error }: { error: unknown }) {
  const cache = useQueryClient();
  const navigate = useNavigate();
  useEffect(() => {
    if (
      error instanceof RequestFailure &&
      ["SESSION_EXPIRED", "PASSWORD_CHANGE_REQUIRED"].includes(error.code)
    ) {
      cache.clear();
      navigate(error.code === "SESSION_EXPIRED" ? "/login" : "/password", {
        replace: true,
      });
    }
  }, [error, cache, navigate]);
  return error ? (
    <p role="alert">{error instanceof Error ? error.message : String(error)}</p>
  ) : null;
}
function Back() {
  const me = useLoaderData<Identity>();
  return (
    <p>
      <Link to={home(me)}>返回首页</Link>
    </p>
  );
}
const impact =
  "原计划停止，移除今天未开始和未来任务，保留历史实绩和原计划。原教练失去档案与实绩访问；原私聊双方只读。新教练可读档案和历史训练、饮食、身体数据，照片需逐张授权，不可见旧计划、反馈或聊天。";
export function InvitePage({ cache }: { cache: QueryClient }) {
  const me = useLoaderData<Identity | null>();
  return <InviteContent key={me?.id ?? "anonymous"} cache={cache} />;
}
function InviteContent({ cache }: { cache: QueryClient }) {
  const me = useLoaderData<Identity | null>();
  const location = useLocation();
  const navigate = useNavigate();
  const action = useAction();
  const [code, setCode] = useState(
    () => new URLSearchParams(location.hash.slice(1)).get("code") ?? "",
  );
  const [preview, setPreview] = useState<
    components["schemas"]["InvitePreview"] | null
  >(null);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [success, setSuccess] = useState(false);
  const [previewInvalid, setPreviewInvalid] = useState(false);
  const [lastHash, setLastHash] = useState(location.hash);
  if (lastHash !== location.hash) {
    setLastHash(location.hash);
    if (location.hash) setSuccess(false);
    setCode(new URLSearchParams(location.hash.slice(1)).get("code") ?? "");
    setPreview(null);
    setPreviewInvalid(false);
    setKey(crypto.randomUUID());
  }
  const query = useQuery({
    queryKey: ["invite-preview", me?.id, location.hash],
    enabled:
      !!me &&
      !me.mustChangePassword &&
      me.role === "student" &&
      !!location.hash,
    queryFn: async () =>
      checked(
        await api.POST("/api/v1/invitations/preview", {
          ...write,
          body: {
            code: new URLSearchParams(location.hash.slice(1)).get("code") ?? "",
          },
        }),
      ),
    retry: false,
  });
  const shown = previewInvalid
    ? null
    : (preview ??
      (new URLSearchParams(location.hash.slice(1)).get("code") === code
        ? query.data
        : null));
  if (!me)
    return (
      <section className="card">
        <h1>加入教练指导</h1>
        <p>登录或注册学员账号后查看教练介绍，再由你确认加入。</p>
        <div className="actions">
          <Link to={"/login?returnTo=%2Finvite" + location.hash}>
            登录查看邀请
          </Link>
          <Link to={"/register?returnTo=%2Finvite" + location.hash}>
            创建学员账号
          </Link>
        </div>
      </section>
    );
  if (me.mustChangePassword)
    return (
      <section className="card">
        <h1>请先修改密码</h1>
        <Link to="/password">修改密码</Link>
      </section>
    );
  if (me.role !== "student")
    return (
      <section className="card">
        <h1>仅学员可接受邀请</h1>
        <Back />
      </section>
    );
  return (
    <section className="card home">
      <h1>邀请确认</h1>
      {!success && (
        <p>
          <Link to="/student/relationships">返回我的教练</Link>
          <br />
          先查看教练介绍，再决定是否加入。
        </p>
      )}
      {success ? (
        <>
          <p role="status">已加入指导关系。</p>
          <Link to="/student/relationships">查看我的教练</Link>
        </>
      ) : (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void action.run(async () => {
                setPreview(null);
                setPreviewInvalid(true);
                const value = checked(
                  await api.POST("/api/v1/invitations/preview", {
                    ...write,
                    body: { code },
                  }),
                );
                setPreview(value);
                setPreviewInvalid(false);
                setKey(crypto.randomUUID());
                navigate("/invite#code=" + encodeURIComponent(code), {
                  replace: true,
                });
              });
            }}
          >
            <Input
              id="invite-code"
              label="邀请码"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setPreview(null);
              }}
              required
            />
            <Button className="secondary" disabled={action.busy}>
              查看教练介绍
            </Button>
          </form>
          {query.isFetching && <p role="status">正在查看邀请…</p>}
          <Notice error={query.error} />
          <Notice error={action.error} />
          {shown && (
            <article>
              <h2>{shown.displayName}</h2>
              <p>{shown.introduction || "尚未填写介绍"}</p>
              <p>教练资质为本人自述。</p>
              {shown.currentRelationshipId && (
                <p className="notice">
                  现任教练：
                  {shown.currentCoachDisplayName ?? shown.currentRelationshipId}
                  。确认将结束原指导关系。
                </p>
              )}
              <h3>共享与关系变化</h3>
              <p>{shown.sharingNotice}</p>
              <InviteAvatar code={code} />
              {shown.currentRelationshipId && <p>{shown.changeNotice}</p>}
              <div className="actions">
                <Button
                  disabled={action.busy || query.isFetching}
                  onClick={() =>
                    void action.run(async () => {
                      try {
                        checked(
                          await api.POST("/api/v1/invitations/accept", {
                            params: {
                              header: {
                                "X-FitNourish-Request": "web",
                                "Idempotency-Key": key,
                              },
                            },
                            body: {
                              code,
                              expectedRelationshipId:
                                shown.currentRelationshipId,
                            },
                          }),
                        );
                        cache.clear();
                        setSuccess(true);
                        navigate("/invite", { replace: true });
                      } catch (e) {
                        if (
                          e instanceof RequestFailure &&
                          [
                            "RELATIONSHIP_CHANGED",
                            "INVITATION_INVALID",
                            "KEY_REUSED",
                          ].includes(e.code)
                        ) {
                          setPreview(null);
                          setPreviewInvalid(true);
                          cache.removeQueries({ queryKey: ["invite-preview"] });
                          navigate("/invite", { replace: true });
                        }
                        throw e;
                      }
                    })
                  }
                >
                  确认接受邀请
                </Button>
                <Link to="/student/relationships">取消</Link>
              </div>
            </article>
          )}
        </>
      )}
    </section>
  );
}
export function RelationsPage({ cache }: { cache: QueryClient }) {
  const me = useLoaderData<Identity>();
  return <RelationsContent key={me.id} cache={cache} />;
}
function RelationsContent({ cache }: { cache: QueryClient }) {
  const me = useLoaderData<Identity>();
  const action = useAction();
  const [cursor, setCursor] = useState<string | undefined>();
  const [status, setStatus] = useState("全部");
  const [ending, setEnding] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ["relationships", me.id, cursor],
    queryFn: async () =>
      checked(
        me.role === "admin"
          ? await api.GET("/api/v1/admin/relationships", {
              params: { query: { cursor } },
            })
          : await api.GET("/api/v1/relationships", {
              params: { query: { cursor } },
            }),
      ),
  });
  const confirmation = (r: { id: string }) => (
    <div role="group" aria-label="解除确认">
      <h3>确认解除指导关系？</h3>
      <p>{impact}</p>
      <p>对方会收到关系通知。</p>
      <Button
        className="danger"
        disabled={action.busy}
        onClick={() =>
          void action.run(async () => {
            checked(
              await api.POST("/api/v1/relationships/{relationshipId}/end", {
                params: {
                  path: { relationshipId: r.id },
                  header: { "X-FitNourish-Request": "web" },
                },
                body: { confirm: true },
              }),
            );
            cache.removeQueries({
              predicate: (q) => q.queryKey[0] !== "identity",
            });
            setEnding(null);
            await query.refetch();
          })
        }
      >
        确认解除
      </Button>{" "}
      <Button className="secondary" onClick={() => setEnding(null)}>
        取消解除
      </Button>
    </div>
  );
  const [term, search] = useState("");
  const [more, showMore] = useState<string>();
  const rows = query.data?.items ?? [];
  const active = me.role === "coach" ? rows.filter((r) => !r.endedAt) : [];
  const profiles = useQueries({
    queries: active.map((r) => profileQuery(me.id, r.studentId, r.id)),
  });
  if (me.role === "coach") {
    const paged = !!(cursor || query.data?.nextCursor);
    const byId = new Map(
      active.map((r, i) => [
        r.id,
        profiles[i].error ? undefined : profiles[i].data,
      ]),
    );
    const visible = rows
      .map((r) => ({
        r,
        name:
          byId.get(r.id)?.basic.displayName ||
          "学员 " + r.studentId.slice(0, 6),
        goal: byId.get(r.id)?.goal.primaryGoal,
      }))
      .filter(
        ({ r, name, goal }) =>
          (status === "全部" || !!r.endedAt === (status === "已结束")) &&
          [name, goal, r.studentId].some((t) =>
            t?.toLowerCase().includes(term.trim().toLowerCase()),
          ),
      );
    return (
      <section className="fn-page">
        <header className="fn-heading">
          <h1>学员名单</h1>
          <InviteLink />
        </header>
        <Notice error={query.error} />
        <Notice error={action.error} />
        <div className="fn-panel">
          <div className="fn-tools">
            <div className="fn-tabs" role="group" aria-label="本页指导状态">
              {["全部", "指导中", "已结束"].map((label, i) => (
                <button
                  key={label}
                  aria-pressed={status === label}
                  onClick={() => {
                    setEnding(null);
                    showMore(undefined);
                    setStatus(label);
                  }}
                >
                  {label}
                  <span>
                    {
                      [rows.length, active.length, rows.length - active.length][
                        i
                      ]
                    }
                  </span>
                </button>
              ))}
            </div>
            <NameSearch
              placeholder={paged ? "搜索本页姓名或目标" : "搜索姓名或目标"}
              value={term}
              onChange={search}
            />
          </div>
          <div className="fn-roster fn-th">
            <span>学员</span>
            <span>主要目标</span>
            <span>开始指导</span>
            <span>指导状态</span>
            <span>操作</span>
          </div>
          {query.isPending ? (
            <p className="fn-empty" role="status">
              正在加载…
            </p>
          ) : (
            !visible.length &&
            !query.error && (
              <p className="fn-empty" role="status">
                {rows.length ? "没有符合条件的学员" : "暂无指导关系。"}
                {term && (
                  <button className="fn-link" onClick={() => search("")}>
                    清空搜索
                  </button>
                )}
              </p>
            )
          )}
          {visible.map(({ r, name, goal }) => {
            const url = `/coach/students/${r.studentId}/profile?relationshipId=${r.id}`;
            const who = (
              <>
                <Initial name={name} />
                <strong>{name}</strong>
              </>
            );
            return (
              <article className="fn-entry" key={r.id}>
                <div className="fn-roster">
                  {r.endedAt ? (
                    <div className="fn-name">{who}</div>
                  ) : (
                    <Link className="fn-name" to={url}>
                      {who}
                    </Link>
                  )}
                  <span className="fn-goal" title={goal || undefined}>
                    {goal || (r.endedAt ? "—" : "暂无目标")}
                  </span>
                  <time title={new Date(r.startedAt).toLocaleString()}>
                    {new Date(r.startedAt).toLocaleDateString("sv-SE")}
                  </time>
                  <span className={"fn-state" + (r.endedAt ? " ended" : "")}>
                    <span className="fn-sr">状态：</span>
                    {r.endedAt ? "已结束" : "指导中"}
                  </span>
                  <div className="fn-actions">
                    {!r.endedAt && (
                      <Link aria-label="查看学员档案" to={url}>
                        <FileUser />
                        档案
                      </Link>
                    )}
                    <Link to={`/coach/relationships/${r.id}/note`}>
                      <NotebookPen />
                      <span className="fn-sr">我的私人备注</span>
                      <span aria-hidden="true">备注</span>
                    </Link>
                    <button
                      className="fn-link"
                      aria-label="更多操作"
                      aria-expanded={more === r.id}
                      onClick={() => {
                        setEnding(null);
                        showMore(more === r.id ? undefined : r.id);
                      }}
                    >
                      <Ellipsis />
                    </button>
                  </div>
                </div>
                {more === r.id && (
                  <div className="fn-more">
                    <div>
                      关系编号 {r.id}
                      <br />
                      学员编号 {r.studentId}
                      {r.endedAt && (
                        <p>结束于 {new Date(r.endedAt).toLocaleString()}</p>
                      )}
                    </div>
                    {!r.endedAt &&
                      (ending === r.id ? (
                        confirmation(r)
                      ) : (
                        <Button
                          className="danger"
                          onClick={() => setEnding(r.id)}
                        >
                          解除指导关系
                        </Button>
                      ))}
                  </div>
                )}
              </article>
            );
          })}
          {paged && (
            <div className="fn-more">
              本页共 {rows.length} 人
              {cursor && (
                <Button
                  className="secondary"
                  onClick={() => {
                    search("");
                    setCursor(undefined);
                  }}
                >
                  返回第一页
                </Button>
              )}
              {query.data?.nextCursor && (
                <Button
                  onClick={() => {
                    search("");
                    setCursor(query.data?.nextCursor ?? undefined);
                  }}
                >
                  下一页
                </Button>
              )}
            </div>
          )}
        </div>
      </section>
    );
  }
  return (
    <section className="card home">
      <h1>{me.role === "admin" ? "关系状态" : "我的教练"}</h1>
      <Back />
      {me.role === "student" && (
        <p>
          <Link to="/invite">输入邀请码加入指导</Link>
        </p>
      )}

      <Notice error={query.error} />
      <Notice error={action.error} />
      {query.isPending && <p role="status">正在加载…</p>}
      {query.data?.items.length === 0 && <p>暂无指导关系。</p>}
      {query.data && query.data.items.length > 1 && (
        <div className="list-switch" role="group" aria-label="本页指导状态">
          {["全部", "指导中", "已结束"].map((label) => (
            <Button
              key={label}
              className="quiet"
              aria-pressed={label === status}
              onClick={() => {
                setEnding(null);
                setStatus(label);
              }}
            >
              {label} ·{" "}
              {
                query.data.items.filter(
                  (r) =>
                    label === "全部" || !!r.endedAt === (label === "已结束"),
                ).length
              }
            </Button>
          ))}
          <small>当前页</small>
        </div>
      )}
      {query.data &&
        query.data.items.length > 1 &&
        status !== "全部" &&
        !query.data.items.some(
          (r) => !!r.endedAt === (status === "已结束"),
        ) && <p role="status">本页没有{status}的指导关系。</p>}
      <div className="relations">
        {query.data?.items
          .filter(
            (r) =>
              query.data.items.length <= 1 ||
              status === "全部" ||
              !!r.endedAt === (status === "已结束"),
          )
          .map((r) => (
            <article className="list-item" key={r.id}>
              <h2>
                {me.role === "admin" ? (
                  <>
                    {r.coachDisplayName || "教练"}
                    <small>学员 {r.studentId.slice(0, 8)}</small>
                  </>
                ) : (
                  r.coachDisplayName || "教练"
                )}
              </h2>
              {me.role === "student" && !r.endedAt && (
                <Avatar accountId={r.coachId} />
              )}
              <details>
                <summary>查看编号</summary>
                <p>关系编号：{r.id}</p>
                <p>学员：{r.studentId}</p>
              </details>
              {me.role === "student" && !r.endedAt && (
                <OpenConversation relationshipId={r.id} />
              )}

              <p>
                状态：{r.endedAt ? "已结束" : "指导中"} · 开始：
                {new Date(r.startedAt).toLocaleString()}
              </p>
              {r.endedAt && <p>结束：{new Date(r.endedAt).toLocaleString()}</p>}
              {!r.endedAt &&
                me.role !== "admin" &&
                (ending === r.id ? (
                  confirmation(r)
                ) : (
                  <Button className="danger" onClick={() => setEnding(r.id)}>
                    解除指导关系
                  </Button>
                ))}
            </article>
          ))}
      </div>
      {query.data?.nextCursor && (
        <Button
          className="secondary"
          onClick={() => setCursor(query.data!.nextCursor!)}
        >
          下一页
        </Button>
      )}
      {cursor && (
        <Button className="secondary" onClick={() => setCursor(undefined)}>
          返回第一页
        </Button>
      )}
    </section>
  );
}
export function CoachProfile() {
  const me = useLoaderData<Identity>();
  return <CoachProfileContent key={me.id} />;
}
function CoachProfileContent() {
  const me = useLoaderData<Identity>();
  const action = useAction();
  const [saved, setSaved] = useState(false);
  const q = useQuery({
    queryKey: ["coach-profile", me.id],
    queryFn: async () => checked(await api.GET("/api/v1/me/coach-profile")),
  });
  const [draft, update] = useState<{
    displayName: string;
    introduction: string;
  }>();
  const preview = draft ?? q.data;
  return (
    <section className="fn-page">
      <header className="fn-heading">
        <h1>教练公开资料</h1>
      </header>
      <Notice error={q.error} />
      <div className="fn-public">
        {q.data && (
          <form
            className="fn-panel fn-edit"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              void action.run(async () => {
                checked(
                  await api.PUT("/api/v1/me/coach-profile", {
                    ...write,
                    body: {
                      displayName: String(data.get("displayName")),
                      introduction: String(data.get("introduction")),
                    },
                  }),
                );
                await q.refetch();
                update(undefined);
                setSaved(true);
              });
            }}
          >
            <h2>
              <UserRound />
              个人信息
            </h2>
            <fieldset disabled={action.busy}>
              <Input
                id="displayName"
                name="displayName"
                label="公开姓名"
                required
                maxLength={100}
                value={preview?.displayName ?? ""}
                onChange={(e) => {
                  setSaved(false);
                  update({
                    displayName: e.target.value,
                    introduction: preview?.introduction ?? "",
                  });
                }}
              />
              <div className="field">
                <label htmlFor="introduction">教练介绍</label>
                <textarea
                  id="introduction"
                  name="introduction"
                  value={preview?.introduction ?? ""}
                  maxLength={4000}
                  placeholder="介绍你的擅长领域、带训经验和指导方式"
                  onChange={(e) => {
                    setSaved(false);
                    update({
                      displayName: preview?.displayName ?? "",
                      introduction: e.target.value,
                    });
                  }}
                />
                <small>{preview?.introduction?.length ?? 0} / 4000</small>
              </div>
            </fieldset>
            <Notice error={action.error} />
            <div className="fn-line">
              <Button disabled={action.busy}>
                {action.busy ? "保存中…" : "保存公开资料"}
              </Button>
              {saved ? (
                <span role="status">公开资料已保存。</span>
              ) : (
                draft && <small>尚未保存</small>
              )}
            </div>
          </form>
        )}
        <aside>
          <h2>
            <Eye />
            学员邀请预览
          </h2>
          <div className="fn-panel fn-preview">
            <Track />
            <Avatar
              accountId={me.id}
              editable
              initials={preview?.displayName || "教"}
            />
            <div className="fn-copy">
              <h2>{preview?.displayName?.trim() || "教练姓名"}</h2>
              <p>{preview?.introduction?.trim() || "还没有填写介绍"}</p>
              <small>教练资质由本人自述</small>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
function CopyInvite({ code }: { code: string }) {
  const [note, setNote] = useState("");
  return (
    <div className="actions">
      <Button
        className="secondary"
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(
              window.location.origin +
                "/invite#code=" +
                encodeURIComponent(code),
            );
            setNote("链接已复制");
          } catch {
            setNote("请选中上方链接手动复制");
          }
        }}
      >
        复制邀请链接
      </Button>
      <small aria-live="polite">{note}</small>
    </div>
  );
}
export function InvitationsPage() {
  const me = useLoaderData<Identity>();
  return <InvitationsContent key={me.id} />;
}
function InvitationsContent() {
  const me = useLoaderData<Identity>();
  const action = useAction();
  const [created, setCreated] = useState<
    components["schemas"]["Invite"] | null
  >(null);
  const [cursor, setCursor] = useState<string | undefined>();
  const q = useQuery({
    queryKey: ["invitations", me.id, cursor],
    queryFn: async () =>
      checked(
        await api.GET("/api/v1/invitations", { params: { query: { cursor } } }),
      ),
  });
  return (
    <section className="card home invitations">
      <h1>邀请管理</h1>
      <Back />
      <Link to="/coach/profile">维护教练公开资料</Link>
      <Notice error={action.error} />
      <Notice error={q.error} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          void action.run(async () => {
            setCreated(
              checked(
                await api.POST("/api/v1/invitations", {
                  ...write,
                  body: {
                    expiresAt: new Date(
                      String(data.get("expiresAt")),
                    ).toISOString(),
                  },
                }),
              ),
            );
            await q.refetch();
          });
        }}
      >
        <Input
          id="expiresAt"
          label="邀请到期时间"
          name="expiresAt"
          type="datetime-local"
          required
        />
        <Button disabled={action.busy}>生成一次性邀请</Button>
      </form>
      {created && (
        <div className="notice">
          <p>邀请码仅此次显示，请现在复制保存。</p>
          <Input
            id="created-code"
            label="新邀请码"
            readOnly
            value={created.code}
          />
          <Input
            id="created-link"
            label="邀请链接"
            readOnly
            value={
              window.location.origin +
              "/invite#code=" +
              encodeURIComponent(created.code)
            }
          />
          <CopyInvite key={created.id} code={created.code} />
        </div>
      )}
      <h2>发出的邀请</h2>
      {q.data?.items.length === 0 && <p>暂无邀请。</p>}
      {q.data?.items.map((i) => (
        <article className="list-item" key={i.id}>
          <small>邀请 · {i.id.slice(-8)}</small>
          <p>
            到期：{new Date(i.expiresAt).toLocaleString()} ·{" "}
            {i.consumedAt
              ? "已使用"
              : i.revokedAt
                ? "已撤销"
                : new Date(i.expiresAt) < new Date()
                  ? "已过期"
                  : "有效"}
          </p>
          {!i.revokedAt &&
            !i.consumedAt &&
            new Date(i.expiresAt) > new Date() && (
              <Button
                className="danger"
                disabled={action.busy}
                onClick={() =>
                  void action.run(async () => {
                    checked(
                      await api.DELETE("/api/v1/invitations/{invitationId}", {
                        params: {
                          path: { invitationId: i.id },
                          header: { "X-FitNourish-Request": "web" },
                        },
                      }),
                    );
                    if (created?.id === i.id) setCreated(null);
                    await q.refetch();
                  })
                }
              >
                撤销邀请
              </Button>
            )}
        </article>
      ))}
      {q.data?.nextCursor && (
        <Button
          className="secondary"
          onClick={() => setCursor(q.data!.nextCursor!)}
        >
          下一页
        </Button>
      )}
      {cursor && (
        <Button className="secondary" onClick={() => setCursor(undefined)}>
          返回第一页
        </Button>
      )}
    </section>
  );
}
export function NotificationsPage() {
  const me = useLoaderData<Identity>();
  const action = useAction();
  const [cursor, setCursor] = useState<string | undefined>();
  const q = useQuery({
    queryKey: ["notifications", me.id, cursor],
    queryFn: async () =>
      checked(
        await api.GET("/api/v1/notifications", {
          params: { query: { cursor } },
        }),
      ),
  });
  return (
    <section className="card home notices">
      <h1>关系通知</h1>
      <Back />
      <Notice error={q.error} />
      <Notice error={action.error} />
      {q.data?.items.length === 0 && <p>暂无通知。</p>}
      {q.data?.items.map((n) => (
        <article data-unread={!n.readAt} className="list-item" key={n.id}>
          <h2>
            {n.kind === "relationship_started"
              ? "指导关系已建立"
              : n.kind === "profile_suggestion"
                ? "档案修改建议"
                : "指导关系已结束"}
          </h2>
          <time dateTime={n.createdAt}>
            {new Date(n.createdAt).toLocaleString()}
          </time>
          <details>
            <summary>关系编号 · {n.relationshipId.slice(-8)}</summary>
            <p>{n.relationshipId}</p>
          </details>
          {n.kind === "profile_suggestion" && (
            <p>
              <Link to="/student/profile#suggestions">查看档案建议</Link>
            </p>
          )}
          {n.readAt ? (
            <p>已读</p>
          ) : (
            <Button
              disabled={action.busy}
              onClick={() =>
                void action.run(async () => {
                  checked(
                    await api.PUT(
                      "/api/v1/notifications/{notificationId}/read",
                      {
                        params: {
                          path: { notificationId: n.id },
                          header: { "X-FitNourish-Request": "web" },
                        },
                      },
                    ),
                  );
                  await q.refetch();
                })
              }
            >
              标为已读
            </Button>
          )}
        </article>
      ))}
      {q.data?.nextCursor && (
        <Button
          className="secondary"
          onClick={() => setCursor(q.data!.nextCursor!)}
        >
          下一页
        </Button>
      )}
      {cursor && (
        <Button className="secondary" onClick={() => setCursor(undefined)}>
          返回第一页
        </Button>
      )}
    </section>
  );
}
