import { Brand } from "../Brand";
import { StudentWorkspace } from "../student/StudentWorkspace";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import {
  Outlet,
  Link,
  useLocation,
  useMatches,
  useNavigation,
} from "react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ClipboardList,
  Activity,
  Ruler,
  Camera,
  UserRound,
  UserRoundPlus,
  Link2,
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
import { profileQuery, versionQuery, draftQuery } from "../private-queries";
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
const managementSections = [
  ["students", "学员名单", UsersRound],
  ["invitations", "邀请", UserRoundPlus],
  ["relationships", "指导关系", Link2],
] as const;
const tabs = [
  ["overview", "概览", LayoutDashboard],
  ["plans", "计划编排", Files],
  ["workouts", "训练记录", Dumbbell],
  ["nutrition", "每日营养", Utensils],
  ["meals", "饮食记录", ClipboardList],
  ["progress", "进度与复盘", Activity],
  ["body", "体测与目标", Ruler],
  ["photos", "进度照片", Camera],
  ["profile", "学员档案", UserRound],
] as const;
const details: Record<string, string> = {
  invitations: "邀请",
  relationships: "指导关系",
  profile: "教练公开资料",
  notifications: "关系通知",
  conversations: "会话",
  workouts: "训练详情",
  "plan-versions": "计划版本",
  drafts: "计划草稿",
  note: "私人备注",
};
function StudentNav({
  me,
  id,
  section,
  relationshipId,
}: {
  relationshipId?: string;
  me: Identity;
  id: string;
  section: string;
}) {
  const location = useLocation();
  const rel =
    relationshipId ||
    new URLSearchParams(location.search).get("relationshipId") ||
    undefined;
  const q = useQuery({
    ...profileQuery(me.id, id, rel),
    refetchOnMount: section === "plans" ? false : "always",
    gcTime: 0,
  });
  const profile = q.error ? undefined : q.data;
  const relation = rel || profile?.relationshipId;
  return (
    <div className="student-context">
      <Link to="/coach/students" className="student-context-back">
        <ArrowLeft size={14} aria-hidden="true" />
        <span>返回学员名单</span>
      </Link>
      <div className="student-context-switch">
        <SwitchStudent
          me={me}
          id={id}
          section={section}
          name={profile?.basic.displayName || (profile ? "未填姓名" : "学员")}
        />
      </div>
      <nav aria-label="学员导航" className="student-context-menu">
        {tabs.map(([path, label, Icon]) => (
          <Fragment key={path}>
            {path === "plans" && (
              <h2 className="context-section-heading">训练与营养</h2>
            )}
            {path === "progress" && (
              <h2 className="context-section-heading">进度与档案</h2>
            )}
            <Link
              aria-current={section === path ? "page" : undefined}
              className="student-context-link"
              title={label}
              to={
                "/coach/students/" +
                id +
                "/" +
                path +
                (relation ? "?relationshipId=" + relation : "")
              }
            >
              <Icon size={16} aria-hidden="true" />
              <span>{label}</span>
            </Link>
          </Fragment>
        ))}
      </nav>
    </div>
  );
}
function PlanContext({
  me,
  kind,
  id,
}: {
  me: Identity;
  kind: "drafts" | "plan-versions";
  id: string;
}) {
  const draft = useQuery({
    ...draftQuery(me.id, id),
    enabled: kind === "drafts",
  });
  const version = useQuery({
    ...versionQuery(me.id, id),
    enabled: kind === "plan-versions",
  });
  const q = kind === "drafts" ? draft : version;
  if (q.error || !q.data) return null;
  return (
    <StudentNav
      me={me}
      id={q.data.studentId}
      relationshipId={q.data.relationshipId}
      section="plans"
    />
  );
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
  if (me?.role === "student" && pathname.startsWith("/student"))
    return <StudentWorkspace me={me} logout={logout} />;
  if (pathname === "/invite")
    return (
      <Modern.Provider value>
        <div className="student-app student-invite-app">
          <main className="student-invite-main">
            <Outlet />
          </main>
        </div>
      </Modern.Provider>
    );
  if (
    ["/login", "/register"].includes(pathname) ||
    (pathname === "/password" && me?.role === "student")
  )
    return (
      <Modern.Provider value>
        <main className="student-app student-auth-app">
          <Outlet />
        </main>
      </Modern.Provider>
    );
  if (!coach) {
    if (["/login", "/register", "/password"].includes(pathname))
      return (
        <Modern.Provider value>
          <main className="desk auth grid min-h-screen content-center justify-items-center gap-6 px-4 py-10 text-sm">
            <Brand />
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
    area === "conversations"
      ? "messages"
      : [
            "invitations",
            "relationships",
            "plan-versions",
            "drafts",
            "workouts",
          ].includes(area)
        ? "students"
        : area === "library"
          ? current
          : area;
  const label = groups
    .flatMap(([, items]) => [...items])
    .find(([path]) => path === active)?.[1];
  const child = match?.params.studentId
    ? tabs.find(([path]) => path === section)?.[1]
    : section === "note"
      ? details.note
      : details[area];
  const today = businessToday();
  const messagesLayout = area === "messages" || area === "conversations";
  const viewportLayout =
    messagesLayout || area === "plan-versions" || area === "drafts";
  const studentContext =
    Boolean(match?.params.studentId) ||
    area === "plan-versions" ||
    area === "drafts";
  const managementContext = [
    "students",
    "invitations",
    "relationships",
  ].includes(area);
  const showContext = Boolean(me) && (studentContext || managementContext);
  return (
    <Modern.Provider value>
      <div
        className={
          "desk coach-workspace flex text-sm " +
          (viewportLayout
            ? (messagesLayout ? "message-layout " : "version-viewport ") +
              "h-dvh min-h-0 overflow-hidden "
            : "min-h-screen ") +
          (collapsed ? "compact " : "") +
          (showContext ? "has-context" : "")
        }
      >
        <aside className="rail sticky top-0 flex h-dvh shrink-0 flex-col border-r">
          <Link
            to="/coach"
            aria-label="FitNourish 首页"
            className="flex shrink-0 items-center px-5"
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
        <div
          className={
            "workspace-main relative min-w-0 flex-1" +
            (viewportLayout ? " flex h-full flex-col overflow-hidden" : "")
          }
        >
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
          {loading && (
            <div className="workspace-loading h-px animate-pulse bg-primary" />
          )}
          <div
            className={
              "workspace-body" +
              (viewportLayout ? " min-h-0 flex-1 overflow-hidden" : "")
            }
          >
            {me && showContext && (
              <aside
                className="context-rail"
                aria-label={studentContext ? "学员工作区" : "学员管理"}
              >
                {match?.params.studentId ? (
                  <StudentNav
                    key={match.params.studentId}
                    me={me}
                    id={match.params.studentId}
                    section={section}
                  />
                ) : area === "plan-versions" || area === "drafts" ? (
                  <PlanContext me={me} kind={area} id={section} />
                ) : (
                  <div className="management-context">
                    <h2>学员管理</h2>
                    <nav
                      className="student-context-menu"
                      aria-label="学员管理分区"
                    >
                      {managementSections.map(([destination, title, Icon]) => (
                        <Link
                          key={destination}
                          to={"/coach/" + destination}
                          className="student-context-link"
                          aria-current={
                            area === destination ? "page" : undefined
                          }
                        >
                          <Icon size={16} aria-hidden="true" />
                          <span>{title}</span>
                        </Link>
                      ))}
                    </nav>
                  </div>
                )}
              </aside>
            )}
            <main
              className={
                viewportLayout
                  ? "h-full w-full min-w-0 flex-1 overflow-hidden p-0"
                  : "mx-auto w-full min-w-0 max-w-[1520px] p-5 lg:p-8 2xl:p-10"
              }
              style={
                messagesLayout
                  ? { padding: 0, maxWidth: "none", width: "100%" }
                  : area === ""
                    ? { padding: "16px 24px 24px" }
                    : area === "library" ||
                        area === "templates" ||
                        (area === "students" &&
                          (!match?.params.studentId ||
                            [
                              "progress",
                              "nutrition",
                              "plans",
                              "photos",
                            ].includes(section)))
                      ? { paddingTop: 16 }
                      : undefined
              }
              data-page={match?.params.studentId ? section : area}
            >
              <Outlet />
            </main>
          </div>
        </div>
      </div>
    </Modern.Provider>
  );
}
