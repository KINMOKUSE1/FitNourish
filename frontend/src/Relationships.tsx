import {Dialog,DialogContent,DialogHeader,DialogTitle} from "../preview/ui/dialog";
import {Table,TableHeader,TableHead,TableRow,TableBody,TableCell} from "../preview/ui/table";
import { NoteSheet } from "./coach/NoteSheet";
import { useEffect, useState } from "react";
import {
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { Link, useLoaderData, useLocation, useNavigate } from "react-router";
import { api, type Identity, type ApiError } from "./api";
import type { components } from "./api.generated";
import { useAccountIdentity } from "./coach/AccountIdentity";
import { Plus, UserRoundMinus } from "lucide-react";
import { Button as PrimaryButton } from "../preview/ui/button";
import { Textarea } from "../preview/ui/textarea";
import { Input, Button } from "./ui";
import { OpenConversation } from "./messages/Entry";
import { profileQuery } from "./private-queries";
import { Badge } from "../preview/ui/badge";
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
  if (me.role === "coach") return null;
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
            <Button disabled={action.busy}>查看教练介绍</Button>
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
function RelationshipName({
  r,
}: {
  r: components["schemas"]["RelationshipData"];
}) {
  const me = useLoaderData<Identity>();
  const q = useQuery({
    ...profileQuery(me.id, r.studentId, r.id),
    gcTime: 0,
    enabled: !r.endedAt,
  });
  if (r.endedAt) return <h2 title={r.id}>已结束的指导</h2>;
  return (
    <h2>
      {q.isError
        ? "档案不可用"
        : q.isPending
          ? "读取中…"
          : q.data.basic.displayName || "未填姓名"}
    </h2>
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
  const [ending, setEnding] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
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
  return (
    <section
      className={me.role === "coach" ? "relationship-page" : "card home"}
    >
      <div className="relationship-heading">
        <h1>
          {me.role === "coach"
            ? "指导关系"
            : me.role === "admin"
              ? "关系状态"
              : "我的教练"}
        </h1>
        {me.role === "coach" && (
          <PrimaryButton asChild>
            <Link to="/coach/invitations">
              <Plus aria-hidden="true" />
              邀请学员
            </Link>
          </PrimaryButton>
        )}
      </div>
      {me.role !== "coach" && <Back />}
      {me.role === "student" && (
        <p>
          <Link to="/invite">输入邀请码加入指导</Link>
        </p>
      )}

      <Notice error={query.error} />
      <Notice error={action.error} />
      {query.isPending && <p role="status">正在加载…</p>}
      {query.data?.items.length === 0 && <p>暂无指导关系。</p>}
      {me.role === "coach" && query.data?.items.length !== 0 && (
        <div className="relation-head">
          <span>学员</span>
          <span>状态</span>
          <span>指导开始</span>
          <span>资料</span>
          <span className="sr-only">操作</span>
        </div>
      )}
      {query.data?.items.map((r) => (
        <article
          className={me.role === "coach" ? "relation-row" : "list-item"}
          key={r.id}
        >
          {me.role === "coach" ? (
            <div>
              <RelationshipName r={r} />
              <span className="relation-id" title={r.id}>
                {r.id.slice(0, 8)}
              </span>
            </div>
          ) : (
            <h2>{r.coachDisplayName || "教练"}</h2>
          )}
          {me.role === "student" && !r.endedAt && (
            <Avatar accountId={r.coachId} />
          )}
          {me.role !== "coach" && (
            <>
              <p>关系编号：{r.id}</p>
              <p>学员：{r.studentId}</p>
            </>
          )}
          {me.role === "student" && !r.endedAt && (
            <OpenConversation relationshipId={r.id} />
          )}
          {me.role === "coach" && (
            <div className="actions">
              {!r.endedAt && (
                <Link
                  to={`/coach/students/${r.studentId}/profile?relationshipId=${r.id}`}
                >
                  查看学员档案
                </Link>
              )}
              <Link
                to={`/coach/relationships/${r.id}/note`}
                onClick={(event) => {
                  event.preventDefault();
                  setNote(r.id);
                }}
              >
                我的私人备注
              </Link>
            </div>
          )}
          {me.role === "coach" ? (
            <>
              <span className="relation-status">
                <Badge variant={r.endedAt ? "secondary" : "outline"}>
                  {r.endedAt ? "已结束" : "指导中"}
                </Badge>
              </span>
              <time
                className="relation-date"
                dateTime={r.startedAt}
                title={new Date(r.startedAt).toLocaleString()}
              >
                {new Date(r.startedAt).toLocaleDateString("zh-CN")}
              </time>
            </>
          ) : (
            <p>
              状态：{r.endedAt ? "已结束" : "指导中"} · 开始：
              {new Date(r.startedAt).toLocaleString()}
            </p>
          )}
          {r.endedAt && me.role !== "coach" && (
            <p>结束：{new Date(r.endedAt).toLocaleString()}</p>
          )}
          {!r.endedAt &&
            me.role !== "admin" &&
            (ending === r.id ? (
              <div className="end-confirm" role="group" aria-label="解除确认">
                <h3>确认解除指导关系？</h3>
                <p>{impact}</p>
                <p>对方会收到关系通知。</p>
                <Button
                  disabled={action.busy}
                  onClick={() =>
                    void action.run(async () => {
                      checked(
                        await api.POST(
                          "/api/v1/relationships/{relationshipId}/end",
                          {
                            params: {
                              path: { relationshipId: r.id },
                              header: { "X-FitNourish-Request": "web" },
                            },
                            body: { confirm: true },
                          },
                        ),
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
                <Button onClick={() => setEnding(null)}>取消解除</Button>
              </div>
            ) : (
              <Button
                variant="ghost"
                className={
                  me.role === "coach" ? "relation-end" : "text-destructive"
                }
                aria-label="解除指导关系"
                title="解除指导关系"
                onClick={() => setEnding(r.id)}
              >
                {me.role === "coach" ? (
                  <UserRoundMinus size={16} aria-hidden="true" />
                ) : (
                  "解除指导关系"
                )}
              </Button>
            ))}
        </article>
      ))}
      {query.data?.nextCursor && (
        <Button onClick={() => setCursor(query.data!.nextCursor!)}>
          下一页
        </Button>
      )}
      {cursor && (
        <Button onClick={() => setCursor(undefined)}>返回第一页</Button>
      )}
      {me.role === "coach" && (
        <NoteSheet relationshipId={note} close={() => setNote(null)} />
      )}
    </section>
  );
}
export function CoachProfile() {
  const me = useAccountIdentity();
  return <CoachProfileContent key={me.id} />;
}
function CoachProfileContent() {
  const me = useAccountIdentity();
  const action = useAction();
  const [saved, setSaved] = useState(false);
  const q = useQuery({
    queryKey: ["coach-profile", me.id],
    queryFn: async () => checked(await api.GET("/api/v1/me/coach-profile")),
  });
  return (
    <section className="coach-profile">
      <h1>教练公开资料</h1>
      <Avatar accountId={me.id} editable compact />
      <Notice error={q.error} />
      <Notice error={action.error} />
      {saved && <p role="status">公开资料已保存。</p>}
      {q.data && (
        <form
          className="public-profile-form"
          key={q.data.displayName + q.data.introduction}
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
              setSaved(true);
              await q.refetch();
            });
          }}
        >
          <Input
            id="displayName"
            className="bg-white"
            name="displayName"
            label="公开姓名"
            defaultValue={q.data.displayName}
            required
            maxLength={100}
          />
          <label htmlFor="introduction" className="profile-label">
            教练介绍
          </label>
          <Textarea
            className="min-h-36 bg-white"
            id="introduction"
            name="introduction"
            defaultValue={q.data.introduction}
            maxLength={4000}
            rows={5}
          />
          <Button disabled={action.busy}>保存公开资料</Button>
        </form>
      )}
    </section>
  );
}
export function InvitationsPage() {
  const me = useLoaderData<Identity>();
  return <InvitationsContent key={me.id} />;
}
function CopyInvite({ value, label }: { value: string; label: string }) {
  const [state, set] = useState("");
  return (
    <Button
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          set("已复制");
        } catch {
          set("请手动复制");
        }
      }}
    >
      {state || "复制" + label}
    </Button>
  );
}
function InvitationsContent() {
  const me = useLoaderData<Identity>();
  const action = useAction();
  const [open,setOpen]=useState(false);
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
    <section className="invitation-page">
      <div className="relationship-heading"><h1>邀请管理</h1><PrimaryButton onClick={()=>setOpen(true)}><Plus aria-hidden="true"/>邀请学员</PrimaryButton></div>
      <Notice error={q.error} />
      <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="desk invitation-dialog sm:max-w-lg">
      <DialogHeader><DialogTitle>邀请学员</DialogTitle></DialogHeader>
      <Notice error={action.error}/>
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
        <div
          className="notice grid items-end gap-3 sm:grid-cols-[1fr_auto]"
          key={created.id}
        >
          <p className="col-span-full">邀请码仅此次显示，请现在复制保存。</p>
          <Input
            id="created-code"
            label="新邀请码"
            readOnly
            value={created.code}
          />
          <CopyInvite label="邀请码" value={created.code} />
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
          <CopyInvite
            label="链接"
            value={
              window.location.origin +
              "/invite#code=" +
              encodeURIComponent(created.code)
            }
          />
        </div>
      )}
      </DialogContent></Dialog>
      <h2 className="mb-4 text-sm font-medium">邀请记录</h2>
      <Table><TableHeader><TableRow><TableHead>邀请</TableHead><TableHead>到期时间</TableHead><TableHead>状态</TableHead><TableHead className="text-right"><span className="sr-only">操作</span></TableHead></TableRow></TableHeader><TableBody>
      {q.data?.items.length===0&&<TableRow><TableCell colSpan={4} className="h-32 text-center text-muted-foreground">暂无邀请</TableCell></TableRow>}
      {q.data?.items.map((i) => (
        <TableRow key={i.id}>
          <TableCell title={i.id}>
            邀请 · <span className="font-mono text-xs">{i.id.slice(0, 8)}</span>
          </TableCell>
          <TableCell className="text-muted-foreground tabular-nums">{new Date(i.expiresAt).toLocaleString("zh-CN",{year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"})}</TableCell>
          <TableCell><Badge variant="secondary">
            {i.consumedAt
              ? "已使用"
              : i.revokedAt
                ? "已撤销"
                : new Date(i.expiresAt) < new Date()
                  ? "已过期"
                  : "有效"}
          </Badge></TableCell>
          <TableCell className="text-right">{!i.revokedAt &&
            !i.consumedAt &&
            new Date(i.expiresAt) > new Date() && (
              <Button variant="ghost"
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
            )}</TableCell>
        </TableRow>
      ))}</TableBody></Table>
      {q.data?.nextCursor && (
        <Button onClick={() => setCursor(q.data!.nextCursor!)}>下一页</Button>
      )}
      {cursor && (
        <Button onClick={() => setCursor(undefined)}>返回第一页</Button>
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
    <section className="card home">
      <h1>关系通知</h1>
      <Back />
      <Notice error={q.error} />
      <Notice error={action.error} />
      {q.data?.items.length === 0 && <p>暂无通知。</p>}
      {q.data?.items.map((n) => (
        <article
          className={
            me.role === "coach" ? "management-row notification" : "list-item"
          }
          key={n.id}
        >
          <h2>
            {n.kind === "relationship_started"
              ? "指导关系已建立"
              : n.kind === "profile_suggestion"
                ? "档案修改建议"
                : "指导关系已结束"}
          </h2>
          <p>
            <span title={n.relationshipId}>
              关系：
              {me.role === "coach"
                ? n.relationshipId.slice(0, 8)
                : n.relationshipId}
            </span>{" "}
            · {new Date(n.createdAt).toLocaleString()}
          </p>
          {me.role === "student" && n.kind === "profile_suggestion" && (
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
        <Button onClick={() => setCursor(q.data!.nextCursor!)}>下一页</Button>
      )}
      {cursor && (
        <Button onClick={() => setCursor(undefined)}>返回第一页</Button>
      )}
    </section>
  );
}
