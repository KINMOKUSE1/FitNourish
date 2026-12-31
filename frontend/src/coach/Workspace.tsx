import { useEffect, useState, type ReactNode } from "react";
import {
  Outlet,
  Link,
  useLocation,
  useMatches,
  useNavigation,
} from "react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Bell,
  CalendarDays,
  ChevronRight,
  Dumbbell,
  Files,
  LayoutDashboard,
  MessageSquareText,
  PanelLeft,
  UsersRound,
  Utensils,
} from "lucide-react";
import { Button } from "../../preview/ui/button";
import { AccountMenu, type AccountView } from "./AccountMenu";
import { Modern } from "../ui";
import { profileQuery,versionQuery,draftQuery } from "../private-queries";
import type { Identity } from "../api";
import { SwitchStudent } from "./Students";
import { businessToday } from "../plans/types";
const groups = [
  [
    "工作空间",
    [
      ["", "工作台", LayoutDashboard],
      ["students", "学员管理", UsersRound],
      ["messages", "消息中心", MessageSquareText],
    ],
  ],
  [
    "资料库",
    [
      ["templates", "私人训练模板", Files],
      ["library/exercises", "动作库", Dumbbell],
      ["library/foods", "食物库", Utensils],
    ],
  ],
] as const;
const tabs = [
  ["overview", "概览"],
  ["plans", "计划编排"],
  ["workouts", "训练记录"],
  ["nutrition", "每日营养"],
  ["meals", "饮食记录"],
  ["progress", "进度与复盘"],
  ["body", "体测与目标"],
  ["photos", "进度照片"],
  ["profile", "学员档案"],
] as const;
const details: Record<string, string> = {
  invitations:"邀请",relationships:"指导关系",
  profile: "教练公开资料",
  notifications: "关系通知",
  conversations: "会话",
  workouts: "训练详情",
  "plan-versions": "计划版本",
  drafts: "计划草稿",
  note: "私人备注",
};
function Brand() {
  return (
    <span className="brand-lockup" aria-label="FitNourish">
      <svg
        className="brand-symbol"
        width="34"
        height="32"
        viewBox="0 0 40 34"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M17 3H40L35 11H21L10 31H0L13 8C14 5 15 4 17 3Z"
          fill="currentColor"
        />
        <path
          d="M22 15H33L28.5 23H24L19.5 31H10.5L19 16.5C19.5 15.5 20.5 15 22 15Z"
          fill="currentColor"
        />
      </svg>
      <span className="brand-wordmark">FitNourish</span>
    </span>
  );
}
function StudentNav({
  me,
  id,
  section,relationshipId,
}: {
  relationshipId?:string;
  me: Identity;
  id: string;
  section: string;
}) {
  const rel = relationshipId||
    new URLSearchParams(useLocation().search).get("relationshipId") ||
    undefined;
  const q = useQuery({
    ...profileQuery(me.id, id, rel),
    enabled: section !== "profile",
    refetchOnMount: section === "plans" ? false : "always",
    gcTime: 0,
  });
  const profile = q.error ? undefined : q.data;
  const relation = rel || profile?.relationshipId;
  return (
    <div className="mb-7 flex flex-wrap items-center gap-x-6 gap-y-3 border-b pb-3">
      <SwitchStudent
        me={me}
        id={id}
        section={section}
        name={
          section === "profile"
            ? undefined
            : profile?.basic.displayName || (profile ? "未填姓名" : "学员")
        }
      />
      <nav aria-label="学员导航" className="flex flex-wrap items-center gap-1">
        {tabs.map(([path, label]) => (
          <Link
            key={path}
            aria-current={section === path ? "page" : undefined}
            className="rounded-md px-2.5 py-1.5 text-muted-foreground hover:bg-muted aria-[current]:bg-muted aria-[current]:font-medium aria-[current]:text-foreground"
            to={
              "/coach/students/" +
              id +
              "/" +
              path +
              (relation ? "?relationshipId=" + relation : "")
            }
          >
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
function PlanContext({me,kind,id}:{me:Identity,kind:"drafts"|"plan-versions",id:string}){
 const draft=useQuery({...draftQuery(me.id,id),enabled:kind==="drafts"});
 const version=useQuery({...versionQuery(me.id,id),enabled:kind==="plan-versions"});
 const q=kind==="drafts"?draft:version;
 if(q.error||!q.data)return null;
 return <StudentNav me={me} id={q.data.studentId} relationshipId={q.data.relationshipId} section="plans"/>;
}
export function Workspace({
  logout,
  accountForms,
}: {
  logout: ReactNode;
  accountForms: (me: Identity, view: AccountView) => ReactNode;
}) {
  const { pathname, hash } = useLocation();
  const match = useMatches().at(-1);
  const me = match?.data as Identity | undefined;
  const [collapsed, collapse] = useState(false);
  const loading = useNavigation().state === "loading";
  useEffect(() => {
    if (!hash) document.documentElement.scrollTop = 0;
  }, [pathname, hash]);
  const coach = pathname === "/coach" || pathname.startsWith("/coach/");
  if (!coach) {
    if (["/login", "/register", "/password"].includes(pathname))
      return (
        <Modern.Provider value>
          <main className="desk auth grid min-h-screen content-center justify-items-center gap-6 px-4 py-10 text-sm">
            <Brand />
            {me&&(area==="plan-versions"||area==="drafts")&&<PlanContext me={me} kind={area} id={section}/>}
            {["students","invitations","relationships"].includes(area)&&!match?.params.studentId&&!match?.params.relationshipId&&<nav className="client-management-tabs" aria-label="学员管理分区">{[["students","学员名单"],["invitations","邀请"],["relationships","指导关系"]].map(([path,title])=><Link key={path} aria-current={area===path?"page":undefined} to={"/coach/"+path}>{title}</Link>)}</nav>}
            <Outlet />
          </main>
        </Modern.Provider>
      );
    return (
      <div className="legacy">
        <header>
          <Link to="/" aria-label="FitNourish 首页">
            <Brand />
          </Link>
          <span>训练与营养，循序有据</span>
        </header>
        <main>
          <Outlet />
        </main>
      </div>
    );
  }
  const current = pathname.replace(/^\/coach\/?/, "");
  const area = current.split("/")[0];
  const section = current.split("/").at(-1) ?? "";
  const active =
    area === "conversations" ? "messages" : ["invitations","relationships","plan-versions","drafts","workouts"].includes(area)?"students":area === "library" ? current : area;
  const label = groups
    .flatMap(([, items]) => [...items])
    .find(([path]) => path === active)?.[1];
  const child = match?.params.studentId
    ? tabs.find(([path]) => path === section)?.[1]
    : section === "note"
      ? details.note
      : details[area];
  const today = businessToday();
  return (
    <Modern.Provider value>
      <div
        className={
          "desk coach-workspace flex min-h-screen text-sm " +
          (collapsed ? "compact" : "")
        }
      >
        <aside className="rail sticky top-0 flex h-dvh shrink-0 flex-col border-r">
          <Link
            to="/coach"
            aria-label="FitNourish 首页"
            className="flex h-16 shrink-0 items-center px-5"
          >
            <Brand />
          </Link>
          <nav
            aria-label="业务导航"
            tabIndex={0}
            className="min-h-0 flex-1 space-y-6 overflow-y-auto px-3 pt-4"
          >
            {groups.map(([group, items]) => (
              <div key={group}>
                <p className="mb-2 px-2 text-xs font-medium text-muted-foreground">
                  {group}
                </p>
                {items.map(([path, text, Icon]) => (
                  <Link
                    title={text}
                    key={path}
                    aria-label={text}
                    aria-current={active === path ? "page" : undefined}
                    className="rail-link"
                    to={path ? "/coach/" + path : "/coach"}
                  >
                    <Icon aria-hidden="true" />
                    <span>{text}</span>
                  </Link>
                ))}
              </div>
            ))}
          </nav>
          <div className="account-area border-t px-3 py-4">
            {me && (
              <AccountMenu
                me={me}
                brand={<Brand />}
                logout={logout}
                render={accountForms}
              />
            )}
          </div>
        </aside>
        <div className="min-w-0 flex-1">
          <header className="workspace-bar flex h-14 items-center gap-3 border-b px-5 lg:px-8">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="切换侧栏"
              className="-ml-2"
              onClick={() => collapse(!collapsed)}
            >
              <PanelLeft aria-hidden="true" />
            </Button>
            <span className="h-4 border-l" />
            <Link
              to="/coach"
              className="text-muted-foreground hover:text-foreground"
            >
              教练端
            </Link>
            {label && (
              <>
                <ChevronRight
                  aria-hidden="true"
                  className="size-3.5 text-muted-foreground"
                />
                <Link to={active ? "/coach/" + active : "/coach"}>{label}</Link>
              </>
            )}
            {child && (
              <>
                <ChevronRight
                  aria-hidden="true"
                  className="size-3.5 text-muted-foreground"
                />
                <span>{child}</span>
              </>
            )}
            <span className="ml-auto hidden items-center gap-2 text-xs text-muted-foreground sm:flex">
              <CalendarDays aria-hidden="true" size={15} />
              {new Date(today + "T12:00:00+08:00").toLocaleDateString("zh-CN", {
                timeZone: "Asia/Shanghai",
                year: "numeric",
                month: "long",
                day: "numeric",
                weekday: "short",
              })}
            </span>
            <Button variant="ghost" size="icon-sm" asChild>
              <Link
                title="关系通知"
                aria-label="关系通知"
                to="/coach/notifications"
              >
                <Bell aria-hidden="true" />
              </Link>
            </Button>
          </header>
          {loading && <div className="h-px animate-pulse bg-primary" />}
          <main
            className="mx-auto w-full max-w-[1520px] p-5 lg:p-8 2xl:p-10"
            data-page={match?.params.studentId ? section : area}
          >
            {me && match?.params.studentId && (
              <StudentNav
                key={match.params.studentId}
                me={me}
                id={match.params.studentId}
                section={section}
              />
            )}
            {me&&(area==="plan-versions"||area==="drafts")&&<PlanContext me={me} kind={area} id={section}/>}
            {["students","invitations","relationships"].includes(area)&&!match?.params.studentId&&!match?.params.relationshipId&&<nav className="client-management-tabs" aria-label="学员管理分区">{[["students","学员名单"],["invitations","邀请"],["relationships","指导关系"]].map(([path,title])=><Link key={path} aria-current={area===path?"page":undefined} to={"/coach/"+path}>{title}</Link>)}</nav>}
            <Outlet />
          </main>
        </div>
      </div>
    </Modern.Provider>
  );
}
