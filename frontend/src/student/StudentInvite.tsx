import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLoaderData, useLocation, useNavigate } from "react-router";
import { Accordion } from "radix-ui";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Link2,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Input } from "../../preview/ui/input";
import { Root as Label } from "@radix-ui/react-label";
import { Skeleton } from "../../preview/ui/skeleton";
import type { Identity } from "../api";
import { ApiFailure, ErrorNotice, useRequestKey } from "../requests";
import {
  previewInvitation,
  acceptInvitation,
  invitationCode,
} from "./coach-actions";
import { CoachingScope } from "./CoachingScope";
import { StudentAvatar } from "./StudentAvatar";
export function StudentInvite() {
  const me = useLoaderData<Identity | null>();
  return <Invitation key={me?.id ?? "anonymous"} me={me} />;
}
function Invitation({ me }: { me: Identity | null }) {
  const cache = useQueryClient(),
    navigate = useNavigate(),
    location = useLocation();
  const hashCode =
    new URLSearchParams(location.hash.slice(1)).get("code") ?? "";
  const [input, setInput] = useState(hashCode),
    [requested, setRequested] = useState<string | undefined>(
      hashCode || undefined,
    ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>(),
    [validation, setValidation] = useState(""),
    [success, setSuccess] = useState<{ name: string }>();
  const lock = useRef(false),
    key = useRequestKey();
  const [previousCode, setPreviousCode] = useState(hashCode);
  if (previousCode !== hashCode) {
    setPreviousCode(hashCode);
    setInput(hashCode);
    setRequested(hashCode || undefined);
    if (hashCode) setSuccess(undefined);
  }
  const eligible = me?.role === "student" && !me.mustChangePassword;
  const query = useQuery({
    queryKey: ["invite-preview", me?.id, requested],
    enabled: !!eligible && !!requested && !success,
    retry: false,
    queryFn: ({ signal }) => previewInvitation(requested!, signal),
  });
  const shown =
    !query.error && requested === invitationCode(input)
      ? query.data
      : undefined;
  const returnHash = hashCode
    ? `#code=${encodeURIComponent(hashCode)}`
    : requested
      ? `#code=${encodeURIComponent(requested)}`
      : "";
  const returnTo =
    me?.role === "student"
      ? "/student/relationships"
      : me
        ? `/${me.role}`
        : "/login";
  return (
    <div className="student-invite-page">
      <div className="student-subpage-heading">
        <Button variant="ghost" size="icon" asChild>
          <Link to={returnTo} aria-label="返回">
            <ArrowLeft size={21} />
          </Link>
        </Button>
        <span className="student-invite-wordmark">
          Fit<span>Nourish</span>
        </span>
      </div>
      {success ? (
        <section className="student-invite-success">
          <span>
            <Check size={34} />
          </span>
          <h1>新的指导，准备开始</h1>
          <p>已加入{success.name}的指导</p>
          <div className="student-invite-next">
            <ClipboardList size={26} />
            <h2>让教练更了解你</h2>
            <p>补充训练条件和饮食习惯，也可以稍后再填。</p>
            <Button className="student-primary w-full" asChild>
              <Link to="/student/profile">
                查看个人资料
                <ChevronRight size={17} />
              </Link>
            </Button>
            <Button variant="ghost" className="w-full" asChild>
              <Link to="/student/relationships">先看看我的教练</Link>
            </Button>
          </div>
        </section>
      ) : !me ? (
        <section className="student-invite-welcome">
          <span>
            <UserRound size={32} />
          </span>
          <h1>开始你的教练指导</h1>
          <p>登录后先核对教练介绍和资料共享范围，再由你决定是否加入。</p>
          <Button className="student-primary w-full" asChild>
            <Link to={`/login?returnTo=%2Finvite${returnHash}`}>
              登录查看邀请
              <ChevronRight size={17} />
            </Link>
          </Button>
          <Button variant="outline" className="w-full" asChild>
            <Link to={`/register?returnTo=%2Finvite${returnHash}`}>
              创建学员账号
            </Link>
          </Button>
        </section>
      ) : me.mustChangePassword ? (
        <section className="student-invite-welcome">
          <ShieldCheck size={34} />
          <h1>先更新登录密码</h1>
          <p>完成后可以返回这份邀请。</p>
          <Button className="student-primary w-full" asChild>
            <Link to={`/password?returnTo=%2Finvite${returnHash}`}>
              修改密码后继续
            </Link>
          </Button>
        </section>
      ) : me.role !== "student" ? (
        <section className="student-invite-welcome">
          <UserRound size={34} />
          <h1>请使用学员账号查看邀请</h1>
          <p>当前账号不是学员，尚未建立指导关系。</p>
          <Button variant="outline" asChild>
            <Link to={`/${me.role}`}>返回当前工作区</Link>
          </Button>
        </section>
      ) : (
        <>
          <header className="student-invite-title">
            <span>
              <Link2 size={18} />
              教练邀请
            </span>
            <h1>{shown ? "认识你的下一位教练" : "和教练一起，开始下一阶段"}</h1>
            <p>
              {shown
                ? "先了解对方，再决定是否加入指导"
                : "输入教练发来的邀请码，或粘贴完整邀请链接"}
            </p>
          </header>
          <form
            className="student-invite-code"
            onSubmit={(event) => {
              event.preventDefault();
              if (busy) return;
              const code = invitationCode(input);
              setValidation("");
              setError(undefined);
              if (!code || code.length > 256) {
                setValidation("请输入有效的邀请码，或带邀请码的邀请链接");
                return;
              }
              setInput(code);
              key.resetKey();
              if (requested === code) void query.refetch();
              else setRequested(code);
              navigate(`/invite#code=${encodeURIComponent(code)}`, {
                replace: true,
              });
            }}
          >
            <Label htmlFor="student-invite-code">邀请码或邀请链接</Label>
            <div>
              <Input
                id="student-invite-code"
                className="h-11 text-base md:text-base"
                value={input}
                maxLength={4096}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="粘贴教练发来的邀请"
                disabled={busy}
                onChange={(event) => {
                  setInput(event.target.value);
                  setRequested(undefined);
                  setError(undefined);
                  setValidation("");
                  key.resetKey();
                }}
              />
              <Button
                variant="outline"
                disabled={busy || query.isFetching || !input.trim()}
              >
                {query.isFetching ? "查看中…" : shown ? "重新查看" : "查看"}
              </Button>
            </div>
          </form>
          {validation && (
            <p role="alert" className="student-invite-error">
              {validation}
            </p>
          )}
          <InvitationError
            error={error ?? query.error}
            returnHash={returnHash}
          />
          {query.isFetching && !shown && (
            <Skeleton className="h-60 w-full rounded-2xl" />
          )}
          {shown && (
            <>
              <section className="student-invited-coach">
                <StudentAvatar
                  name={shown.displayName}
                  inviteCode={requested}
                  onError={setError}
                  size={80}
                />
                <div>
                  <span>受邀指导教练</span>
                  <h2>{shown.displayName}</h2>
                </div>
                {shown.introduction ? (
                  <p>{shown.introduction}</p>
                ) : (
                  <p>教练尚未填写介绍，可以先与对方确认指导安排。</p>
                )}
              </section>
              {shown.currentRelationshipId && (
                <div className="student-coach-change">
                  <span>当前教练</span>
                  <strong>{shown.currentCoachDisplayName || "现任教练"}</strong>
                  <ChevronRight size={17} />
                  <span>加入后将更换为</span>
                  <strong>{shown.displayName}</strong>
                </div>
              )}
              <section className="student-invite-sharing">
                <h2>加入后，共享哪些内容</h2>
                <CoachingScope />
                <Accordion.Root type="single" collapsible>
                  <Accordion.Item value="details">
                    <Accordion.Header>
                      <Accordion.Trigger>
                        <span>完整共享说明</span>
                        <ChevronDown size={15} />
                      </Accordion.Trigger>
                    </Accordion.Header>
                    <Accordion.Content>
                      <p>{shown.sharingNotice}</p>
                      {shown.currentRelationshipId && (
                        <p>{shown.changeNotice}</p>
                      )}
                    </Accordion.Content>
                  </Accordion.Item>
                </Accordion.Root>
              </section>
              {shown.currentRelationshipId && (
                <div className="student-invite-change-summary">
                  <h2>原来的安排会怎样</h2>
                  <p>
                    旧计划停止后续安排，已有个人实绩和原计划保留；原私聊改为只读，原教练停止访问档案、照片与记录评论。
                  </p>
                </div>
              )}
              <div className="student-invite-action">
                <Button
                  className="student-primary w-full"
                  disabled={busy || query.isFetching}
                  onClick={async () => {
                    if (lock.current || !requested) return;
                    lock.current = true;
                    setBusy(true);
                    setError(undefined);
                    try {
                      const body = {
                        code: requested,
                        expectedRelationshipId: shown.currentRelationshipId,
                      };
                      await acceptInvitation(
                        requested,
                        shown.currentRelationshipId,
                        key.keyFor(body),
                      );
                      setSuccess({ name: shown.displayName });
                      cache.clear();
                      navigate("/invite", { replace: true });
                    } catch (reason) {
                      setError(reason);
                      if (
                        reason instanceof ApiFailure &&
                        [
                          "RELATIONSHIP_CHANGED",
                          "INVITATION_INVALID",
                          "KEY_REUSED",
                        ].includes(reason.code)
                      ) {
                        setRequested(undefined);
                        cache.removeQueries({ queryKey: ["invite-preview"] });
                        key.resetKey();
                      }
                    } finally {
                      lock.current = false;
                      setBusy(false);
                    }
                  }}
                >
                  {busy
                    ? "正在加入…"
                    : shown.currentRelationshipId
                      ? "确认更换指导教练"
                      : "确认加入指导"}
                  <ChevronRight size={18} />
                </Button>
                <Link to="/student/relationships">暂不加入</Link>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
function InvitationError({
  error,
  returnHash,
}: {
  error: unknown;
  returnHash: string;
}) {
  const cache = useQueryClient(),
    navigate = useNavigate();
  const auth =
    error instanceof ApiFailure &&
    ["SESSION_EXPIRED", "PASSWORD_CHANGE_REQUIRED"].includes(error.code);
  useEffect(() => {
    if (auth && error instanceof ApiFailure) {
      cache.clear();
      navigate(
        `${error.code === "SESSION_EXPIRED" ? "/login" : "/password"}?returnTo=%2Finvite${returnHash}`,
        { replace: true },
      );
    }
  }, [auth, error, cache, navigate, returnHash]);
  if (auth) return null;
  if (error instanceof ApiFailure) {
    const copy: Record<string, string> = {
      INVITATION_INVALID: "这份邀请已失效或已使用，请向教练索取新邀请。",
      RELATIONSHIP_CHANGED: "当前教练已有变化，请重新查看邀请后再确认。",
      KEY_REUSED: "邀请内容已有变化，请重新查看。",
    };
    if (copy[error.code])
      return (
        <p className="student-invite-error" role="alert">
          {copy[error.code]}
        </p>
      );
  }
  return <ErrorNotice error={error} />;
}
