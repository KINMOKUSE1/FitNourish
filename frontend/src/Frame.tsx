import { useQuery } from "@tanstack/react-query";
import { profileQuery } from "./private-queries";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useMatches,
  useNavigation,
} from "react-router";
import {
  Activity,
  Apple,
  Bell,
  BookOpen,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronRight,
  CircleUserRound,
  Dumbbell,
  House,
  KeyRound,
  LayoutGrid,
  Menu,
  MessageCircle,
  NotebookTabs,
  Salad,
  UsersRound,
  UserRoundPlus,
  X,
  type LucideIcon,
} from "lucide-react";
import type { Identity } from "./api";
import { businessToday } from "./plans/types";

export function Brand() {
  return (
    <span className="wordmark">
      <svg
        width="34"
        height="34"
        viewBox="0 0 40 40"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M1 33 12 11Q14 6 21 6H40L36 14H22Q19 14 18 17L10 33ZM14 33 21 18H34L30 26H25L22 33Z" />
      </svg>
      FitNourish
    </span>
  );
}
type Item = [string, string, LucideIcon];
const items: Record<Identity["role"], Item[]> = {
  coach: [
    ["", "工作台", LayoutGrid],
    ["relationships", "学员名单", UsersRound],
    ["messages", "消息与记录反馈", MessageCircle],
    ["invitations", "邀请管理", UserRoundPlus],
    ["templates", "私人训练模板", NotebookTabs],
    ["profile", "教练公开资料", CircleUserRound],
  ],
  student: [
    ["", "今天", House],
    ["calendar", "日历与我的计划", CalendarDays],
    ["workouts", "实际训练与自主记录", Dumbbell],
    ["nutrition", "实际饮食与每日汇总", Salad],
    ["progress", "进度分析", ChartNoAxesCombined],
    ["messages", "消息与记录反馈", MessageCircle],
    ["relationships", "我的教练", UsersRound],
    ["profile", "个人档案", CircleUserRound],
    ["body", "身体测量", Activity],
    ["photos", "进度照片", BookOpen],
  ],
  admin: [
    ["", "管理中心", LayoutGrid],
    ["accounts", "账号管理", UsersRound],
    ["relationships", "关系状态", NotebookTabs],
  ],
};
const library: Item[] = [
  ["library/exercises", "动作库", Dumbbell],
  ["library/foods", "食物库", Apple],
];
const dock: Item[] = [
  ["", "今天", House],
  ["calendar", "计划", CalendarDays],
  ["nutrition", "饮食", Salad],
  ["progress", "进度", Activity],
  ["messages", "消息", MessageCircle],
];
const roles = { coach: "教练", student: "学员", admin: "管理员" };
const tabs = [
  ["profile", "档案"],
  ["plans", "计划"],
  ["workouts", "训练"],
  ["nutrition", "饮食"],
  ["progress", "进度"],
  ["body", "身体数据"],
  ["photos", "照片"],
];
export function StudentBadge({
  me,
  student,
  relation,
}: {
  me: Identity;
  student: string;
  relation?: string;
}) {
  const profile = useQuery({
    ...profileQuery(me.id, student, relation),
    staleTime: 1000,
  });
  return (
    <span
      className="student-badge"
      title={
        profile.error
          ? undefined
          : (profile.data?.basic?.displayName ?? undefined)
      }
    >
      当前学员 ·{" "}
      {(!profile.error && profile.data?.basic?.displayName) ||
        student.slice(0, 6)}
    </span>
  );
}
const pageNames: Record<string, string> = {
  drafts: "计划编辑器",
  workouts: "训练记录",
  conversations: "会话",
  "plan-versions": "已交付计划",
  notifications: "指导通知",
  meals: "饮食历史",
  relationships: "私人备注",
};
// Keep workbench filters in memory only for this signed-in coach.
function CoachWorkspace() {
  const [planView, setPlanView] = useState<DeskFilters["planView"]>();
  const [cursor, setCursor] = useState<string>();
  const [inspect, setInspect] = useState<string>();
  const [search, setSearch] = useState("");
  const [perspective, setPerspective] = useState<"list" | "week" | "inbox">(
    "list",
  );
  const [focus, setFocus] = useState<"all" | "training" | "food" | "feedback">(
    "all",
  );
  return (
    <Outlet
      context={
        {
          planView,
          setPlanView,
          perspective,
          setPerspective,
          inspect,
          setInspect,
          cursor,
          setCursor,
          search,
          setSearch,
          focus,
          setFocus,
        } satisfies DeskFilters
      }
    />
  );
}
export type DeskFilters = {
  planView?: {
    relationshipId: string;
    from: string;
    day: string;
    week: boolean;
  };
  setPlanView: (view: DeskFilters["planView"]) => void;
  perspective: "list" | "week" | "inbox";
  setPerspective: (mode: DeskFilters["perspective"]) => void;
  inspect?: string;
  setInspect: (id: string) => void;
  cursor?: string;
  setCursor: (value?: string) => void;
  search: string;
  setSearch: (value: string) => void;
  focus: "all" | "training" | "food" | "feedback";
  setFocus: (value: "all" | "training" | "food" | "feedback") => void;
};
export function Frame({ logout }: { logout: ReactNode }) {
  const me = useMatches().at(-1)?.data as Identity | undefined;
  const { pathname, search, hash } = useLocation();
  const navigation = useNavigation();
  const [open, setOpen] = useState(false);

  const drawer = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) drawer.current?.showModal();
  }, [open]);
  const home = "/" + me?.role;
  const isHome = home === pathname;
  const section = pathname.split("/").at(-1);
  const student = pathname.match(/^\/coach\/students\/([^/]+)\//)?.[1];
  const relation = new URLSearchParams(search).get("relationshipId");
  const title = me
    ? ([...items[me.role], ...library].find(
        ([slug]) => home + (slug ? "/" + slug : "") === pathname,
      )?.[1] ??
      tabs.find(([slug]) => slug === section)?.[1] ??
      pageNames[pathname.split("/")[2]] ??
      roles[me.role])
    : pathname === "/register"
      ? "注册"
      : "登录";
  useEffect(() => {
    document.title = title + " · FitNourish";
  }, [title]);
  useEffect(() => {
    drawer.current?.close();
    if (!hash) document.documentElement.scrollTop = 0;
    else if (
      /^#(slot-|meal-|measure|suggestions|versions|schedule|plan-|revision|trend|history|change-goal|stages|collection|upload|comparison|my-avatar)/.test(
        hash,
      )
    ) {
      const jump = () => {
        const node = document.getElementById(hash.slice(1));
        node?.scrollIntoView?.({
          block:
            node.offsetHeight > window.innerHeight / 2 ? "start" : "center",
        });
        return !!node;
      };
      if (!jump()) {
        const watcher = new MutationObserver(() => {
          if (jump()) watcher.disconnect();
        });
        watcher.observe(document.body, { subtree: true, childList: true });
        return () => watcher.disconnect();
      }
    }
  }, [pathname, hash]);
  if (
    !me ||
    me.mustChangePassword ||
    pathname === "/password" ||
    pathname === "/invite"
  )
    return (
      <main className="public">
        {pathname === "/invite" && (
          <div className="invite-brand">
            <Brand />
          </div>
        )}
        <Outlet />
      </main>
    );
  const studio =
    me.role === "coach" &&
    (isHome ||
      pathname === "/coach/profile" ||
      pathname === "/coach/relationships" ||
      (!!student && (section === "profile" || section === "plans")));
  const links = (group: Item[]) =>
    group.map(([slug, label, Icon]) =>
      studio && student && slug === "relationships" ? (
        <Link
          key={slug}
          title={section === "plans" ? label : undefined}
          to="/coach/relationships"
          className="active"
          aria-current="page"
          onClick={() => drawer.current?.close()}
        >
          <Icon />
          {label}
        </Link>
      ) : (
        <NavLink
          key={slug}
          title={section === "plans" ? label : undefined}
          end={!slug}
          to={home + (slug ? "/" + slug : "")}
          onClick={() => drawer.current?.close()}
        >
          <Icon />
          {label}
        </NavLink>
      ),
    );
  const sections =
    me.role === "coach"
      ? items.coach.slice(0, 3)
      : me.role === "admin"
        ? items.admin
        : dock;
  const navigationList = (
    <>
      <Link to={home} className="signature">
        <Brand />
      </Link>
      <nav aria-label="业务导航">
        <small>{roles[me.role]}空间</small>
        {links(items[me.role])}
        <small>公共资源</small>
        {links(library)}
      </nav>
    </>
  );
  const account = (
    <div className="user-panel">
      {studio ? (
        <div className="fn-account">
          <CircleUserRound />
          <div>
            <b>教练账号</b>
            <small title={me.email}>{me.email}</small>
          </div>
        </div>
      ) : (
        <span title={me.email}>{me.email}</span>
      )}
      <Link to="/password">
        <KeyRound />
        修改密码
      </Link>
      {logout}
    </div>
  );
  return (
    <div
      className={
        "frame " +
        me.role +
        (studio ? " studio" : "") +
        (isHome ? " at-home" : "")
      }
      data-page={student ? section : (pathname.split("/")[2] ?? "home")}
    >
      {open && (
        <dialog onClose={() => setOpen(false)} ref={drawer} className="drawer">
          <button
            className="icon close"
            onClick={() => drawer.current?.close()}
            aria-label="关闭菜单"
          >
            <X />
          </button>
          {navigationList}
          {account}
        </dialog>
      )}
      <aside className="rail">{navigationList}</aside>
      <div className="stage">
        <div className="bar">
          <button
            className="icon mobile"
            onClick={() => setOpen(true)}
            aria-label="打开菜单"
          >
            <Menu />
          </button>
          <Link className="mobile" to={home}>
            <Brand />
          </Link>
          <div className="workspace-title">
            {studio ? (
              <>
                <Link aria-label="回到工作台" to={home}>
                  教练空间
                </Link>
                <ChevronRight />
                {student && (
                  <>
                    <Link to="/coach/relationships">学员名单</Link>
                    <ChevronRight />
                  </>
                )}
                {title}
              </>
            ) : (
              <>
                {isHome ? (
                  roles[me.role] + "空间"
                ) : (
                  <Link aria-label="回到工作台" to={home}>
                    ← {sections[0][1]}
                  </Link>
                )}{" "}
                <span>/</span> {title}
              </>
            )}
          </div>
          <div className="bar-end">
            <time>{businessToday().replaceAll("-", " / ")}</time>
            {me.role !== "admin" && (
              <Link
                className="icon"
                aria-label="关系通知"
                to={home + "/notifications"}
              >
                <Bell />
              </Link>
            )}
            <Link
              className="portrait"
              to={me.role === "admin" ? "/password" : home + "/profile"}
              aria-label="个人设置"
            >
              {roles[me.role]}
            </Link>
          </div>
        </div>
        {navigation.state !== "idle" && <div className="loading-line" />}
        <main>
          {!studio && student && (
            <nav className="student-switch" aria-label="当前学员">
              {section !== "profile" && (
                <StudentBadge
                  me={me}
                  student={student}
                  relation={relation ?? undefined}
                />
              )}
              {tabs.map(([page, label]) => (
                <NavLink
                  key={page}
                  to={
                    "/coach/students/" +
                    student +
                    "/" +
                    page +
                    (relation
                      ? "?relationshipId=" + encodeURIComponent(relation)
                      : "")
                  }
                >
                  {label}
                </NavLink>
              ))}
            </nav>
          )}
          {me.role === "coach" ? <CoachWorkspace key={me.id} /> : <Outlet />}
        </main>
        {!open && <footer className="account-anchor">{account}</footer>}
        {me.role === "student" && (
          <nav className="dock" aria-label="快捷导航">
            {links(dock)}
          </nav>
        )}
      </div>
    </div>
  );
}
export function LearnerNav({
  student,
  relation,
}: {
  student: string;
  relation?: string | null;
}) {
  return (
    <nav className="fn-tabs fn-student" aria-label="当前学员">
      {tabs.map(([page, label]) => (
        <NavLink
          key={page}
          to={
            `/coach/students/${student}/${page}` +
            (relation ? "?relationshipId=" + encodeURIComponent(relation) : "")
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
