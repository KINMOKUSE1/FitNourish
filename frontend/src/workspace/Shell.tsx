import { useState } from "react";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useMatches,
  useParams,
  useSearchParams,
} from "react-router";
import {
  Activity,
  LayoutDashboard,
  Users,
  LibraryBig,
  MessagesSquare,
  House,
  CalendarDays,
  ChartNoAxesCombined,
  Plus,
  Menu,
  X,
  ChevronRight,
  UserRound,
  ShieldCheck,
  LogOut,
  Bell,
  ArrowLeft,
  KeyRound,
} from "lucide-react";
import type { Identity } from "../api";
import { SignOut } from "./SignOut";
import { Dialog } from "radix-ui";
type Item = [string, string, typeof House];
export function Shell() {
  const matches = useMatches(),
    loc = useLocation(),
    [open, setOpen] = useState(false);
  const identity = matches
    .map((m) => m.data)
    .find((d) => d && typeof d === "object" && "role" in d) as
    Identity | undefined;
  const role =
    identity?.role ??
    (loc.pathname.startsWith("/coach")
      ? "coach"
      : loc.pathname.startsWith("/admin")
        ? "admin"
        : "student");
  const home = "/" + role,
    auth = ["/login", "/register"].includes(loc.pathname);
  const items: Item[] =
    role === "coach"
      ? [
          ["工作台", home, LayoutDashboard],
          ["学员", home + "/relationships", Users],
          ["资料库", home + "/library", LibraryBig],
          ["消息", home + "/messages", MessagesSquare],
        ]
      : role === "admin"
        ? [
            ["管理概览", home, LayoutDashboard],
            ["账号管理", home + "/accounts", ShieldCheck],
            ["关系状态", home + "/relationships", Users],
            ["公共资源", home + "/library", LibraryBig],
          ]
        : [
            ["今日", home, House],
            ["日历", home + "/calendar", CalendarDays],
            ["进度", home + "/progress", ChartNoAxesCombined],
            ["消息", home + "/messages", MessagesSquare],
          ];
  const title =
    items.find(
      (x) =>
        loc.pathname === x[1] ||
        (x[1] !== home && loc.pathname.startsWith(x[1])),
    )?.[0] ??
    (loc.pathname.includes("nutrition")
      ? "饮食"
      : loc.pathname.includes("workout")
        ? "训练"
        : loc.pathname.includes("profile")
          ? "个人档案"
          : loc.pathname.includes("plans")
            ? "计划"
            : "FitNourish");
  if (auth)
    return (
      <div className="auth-layout">
        <aside className="auth-story">
          <Link to="/login" className="wordmark">
            <Activity />
            FitNourish
          </Link>
          <div>
            <span className="eyebrow">TRAIN · NOURISH · GROW</span>
            <h1>
              每一次努力，
              <br />
              都有迹可循。
            </h1>
            <p>连接训练、营养与真实进步。</p>
            <div className="brand-orbit">
              <Activity size={88} />
            </div>
          </div>
          <small>用心训练，好好生活。</small>
        </aside>
        <main className="auth-main">
          <Outlet />
        </main>
      </div>
    );
  return (
    <div className={"app-frame " + role + "-frame"} data-page={loc.pathname}>
      <a href="#page-content" className="skip-link">
        跳到正文
      </a>
      <aside className="app-sidebar">
        <Link className="wordmark" to={home} onClick={() => setOpen(false)}>
          <Activity />
          FitNourish
        </Link>
        <span className="nav-label">
          {role === "coach"
            ? "教练工作区"
            : role === "admin"
              ? "系统管理"
              : "我的空间"}
        </span>
        <nav aria-label="主要导航">
          {items.map(([text, to, I]) => (
            <NavLink
              key={to}
              to={to}
              end={to === home}
              onClick={() => setOpen(false)}
            >
              <I />
              <span>{text}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <NavLink
            to={
              role === "coach"
                ? home + "/profile"
                : role === "student"
                  ? home + "/me"
                  : "/password"
            }
          >
            <UserRound />{" "}
            {role === "coach"
              ? "教练公开资料"
              : role === "student"
                ? "我的"
                : "账号设置"}
          </NavLink>
          <NavLink to="/password">
            <LogOut />
            账号与安全
          </NavLink>
          <small>{identity?.email}</small>
        </div>
      </aside>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="drawer-scrim" />
          <Dialog.Content
            className="navigation-drawer"
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              (
                document.querySelector(
                  ".mobile-menu",
                ) as HTMLButtonElement | null
              )?.focus();
            }}
          >
            <div className="drawer-title">
              <Dialog.Title>FitNourish</Dialog.Title>
              <Dialog.Close aria-label="关闭导航" className="icon-button">
                <X />
              </Dialog.Close>
            </div>
            <Dialog.Description className="sr-only">
              选择页面
            </Dialog.Description>
            <nav aria-label="展开的导航">
              {items.map(([text, to, I]) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === home}
                  onClick={() => setOpen(false)}
                >
                  <I />
                  {text}
                </NavLink>
              ))}
            </nav>
            <Link
              onClick={() => setOpen(false)}
              to={
                role === "student"
                  ? "/student/me"
                  : role === "coach"
                    ? "/coach/profile"
                    : "/password"
              }
            >
              个人设置
              <ArrowLeft />
            </Link>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <div className="workspace">
        <header className="workspace-header">
          <button
            className="icon-button mobile-menu"
            aria-label={open ? "关闭菜单" : "打开菜单"}
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
          <Link to={home}>FitNourish</Link>
          <ChevronRight />
          <span>{title}</span>
          <div className="header-end">
            <time>
              {new Intl.DateTimeFormat("zh-CN", {
                month: "long",
                day: "numeric",
                weekday: "long",
                timeZone: "Asia/Shanghai",
              }).format(new Date())}
            </time>
            {role !== "admin" && (
              <Link
                className="icon-button"
                aria-label="关系通知"
                to={home + "/notifications"}
              >
                <Bell />
              </Link>
            )}
            <Link
              className="account-chip"
              aria-label="个人设置"
              to={
                role === "student"
                  ? "/student/me"
                  : role === "coach"
                    ? "/coach/profile"
                    : "/password"
              }
            >
              {identity?.email.slice(0, 1).toUpperCase() || "F"}
            </Link>
            {loc.pathname !== "/password" && identity && (
              <>
                <Link
                  className="icon-button"
                  aria-label="修改密码"
                  title="修改密码"
                  to="/password"
                >
                  <KeyRound />
                </Link>
                <SignOut />
              </>
            )}
          </div>
        </header>
        <main id="page-content" className="page-content">
          <StudentContext />
          <Outlet />
        </main>
        {role === "student" && (
          <nav className="bottom-nav" aria-label="手机导航">
            {items.map(([text, to, I], i) => (
              <span key={to}>
                {i === 2 && (
                  <Link
                    className="quick-add"
                    to="/student/record"
                    aria-label="快速记录"
                  >
                    <Plus />
                  </Link>
                )}
                <NavLink
                  to={to}
                  end={to === home}
                  aria-label={text + "（手机）"}
                >
                  <I />
                  <span>{text}</span>
                </NavLink>
              </span>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}
function StudentContext() {
  const p = useParams(),
    [s] = useSearchParams(),
    loc = useLocation();
  if (!loc.pathname.startsWith("/coach/students/") || !p.studentId) return null;
  const base = "/coach/students/" + p.studentId,
    qs = s.get("relationshipId")
      ? "?relationshipId=" + s.get("relationshipId")
      : "";
  return (
    <section className="student-context">
      <div>
        <Link to="/coach/relationships" className="back-link">
          <ArrowLeft />
          学员
        </Link>
        <strong>学员工作区</strong>
      </div>
      <nav aria-label="学员工作区">
        {[
          ["概览", ""],
          ["计划", "plans"],
          ["执行", "calendar"],
          ["进度", "progress"],
          ["档案", "profile"],
        ].map(([name, key]) => (
          <NavLink
            key={key}
            end={key === ""}
            to={base + (key ? "/" + key : "") + qs}
          >
            {name}
          </NavLink>
        ))}
      </nav>
    </section>
  );
}
