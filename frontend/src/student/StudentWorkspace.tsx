import type { ReactNode } from "react";
import { useState } from "react";
import { Link, Outlet, useLocation } from "react-router";
import {
  Bell,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronRight,
  Dumbbell,
  House,
  Images,
  MessageCircle,
  Settings2,
  ShieldCheck,
  UserRound,
  Utensils,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "../../preview/ui/sheet";
import { Button } from "../../preview/ui/button";
import { Modern } from "../ui";
import type { Identity } from "../api";
import { useMyProfile } from "../profiles/useMyProfile";
const tabs = [
  ["/student", "今日", House],
  ["/student/calendar", "日历", CalendarDays],
  ["/student/progress", "进度", ChartNoAxesCombined],
  ["/student/messages", "消息", MessageCircle],
] as const;
const personal = [
  ["/student/profile", "个人资料", UserRound],
  ["/student/relationships", "我的教练", ShieldCheck],
  ["/student/workouts", "训练记录", Dumbbell],
  ["/student/nutrition", "饮食日志", Utensils],
  ["/student/body", "体测与目标", ChartNoAxesCombined],
  ["/student/photos", "进度照片", Images],
  ["/student/library/exercises", "动作库", Dumbbell],
  ["/student/library/foods", "食物库", Utensils],
  ["/student/account", "账号与设置", Settings2],
] as const;
export function StudentWorkspace({
  me,
  logout,
}: {
  me: Identity;
  logout: ReactNode;
}) {
  const { pathname: routePathname, search } = useLocation();
  const pathname = routePathname.replace(/\/+$/, "") || "/";
  const [account, setAccount] = useState(false);
  const profile = useMyProfile(me);
  const name = profile.data?.basic.displayName || "我的";
  const progressSubpage = ["/student/body", "/student/photos"].includes(
    pathname,
  );
  const personalPage = [
    "/student/account",
    "/student/notifications",
    "/student/profile",
    "/student/relationships",
    "/student/workouts",
    "/student/library/exercises",
    "/student/library/foods",
  ].includes(pathname);
  const subpage = progressSubpage || personalPage;
  const chatting = pathname.startsWith("/student/conversations/");
  const focused =
    pathname === "/student/workouts/new" ||
    chatting ||
    (/^\/student\/workouts\/[^/]+$/.test(pathname) &&
      !pathname.endsWith("/new"));
  const rebuilt =
    pathname === "/student" ||
    pathname === "/student/nutrition" ||
    pathname === "/student/meals" ||
    pathname === "/student/calendar" ||
    pathname === "/student/messages" ||
    pathname === "/student/progress" ||
    subpage ||
    pathname.startsWith("/student/plan-versions/") ||
    focused;
  const active = pathname.startsWith("/student/conversations/")
    ? "/student/messages"
    : progressSubpage
      ? "/student/progress"
      : personalPage
        ? ""
        : pathname.startsWith("/student/plan-versions/")
          ? "/student/calendar"
          : ["/student/nutrition", "/student/meals"].includes(pathname)
            ? new URLSearchParams(search).get("from") === "calendar"
              ? "/student/calendar"
              : "/student"
            : pathname;
  return (
    <Modern.Provider value>
      <div
        className={
          "student-app" +
          (focused ? " student-focus" : "") +
          (chatting ? " student-chat-mode" : "")
        }
      >
        {!focused && !subpage && (
          <header className="student-topbar">
            <button
              type="button"
              className="student-avatar"
              aria-label="打开个人菜单"
              onClick={() => setAccount(true)}
            >
              {profile.data?.basic.displayName?.slice(0, 1) || (
                <UserRound size={21} />
              )}
            </button>
            <Link to="/student" className="student-wordmark">
              Fit<span>Nourish</span>
            </Link>
            <Button variant="ghost" size="icon" asChild>
              <Link to="/student/notifications" aria-label="通知">
                <Bell size={21} />
              </Link>
            </Button>
          </header>
        )}
        <main
          id="student-content"
          className={
            rebuilt ? "student-content" : "student-content student-existing"
          }
        >
          {rebuilt ? (
            <Outlet />
          ) : (
            <Modern.Provider value={false}>
              <div className="legacy">
                <Outlet />
              </div>
            </Modern.Provider>
          )}
        </main>
        {!focused && (
          <nav className="student-bottom-nav" aria-label="学员主导航">
            {tabs.map(([to, label, Icon]) => (
              <Link
                key={to}
                to={to}
                aria-current={active === to ? "page" : undefined}
                className={active === to ? "active" : ""}
              >
                <Icon size={22} strokeWidth={1.8} />
                <span>{label}</span>
              </Link>
            ))}
          </nav>
        )}
        <Sheet open={account} onOpenChange={setAccount}>
          <SheetContent
            side="bottom"
            className="student-sheet max-h-[90dvh] gap-0 rounded-t-3xl"
          >
            <SheetHeader>
              <SheetTitle>
                {name}
                {name === "我的" ? "账户" : "的账户"}
              </SheetTitle>
              <SheetDescription>个人资料、记录与设置</SheetDescription>
            </SheetHeader>
            <div className="student-account-links">
              {personal.map(([to, label, Icon]) => (
                <Link to={to} key={to} onClick={() => setAccount(false)}>
                  <Icon size={20} />
                  <span>{label}</span>
                  <ChevronRight size={17} />
                </Link>
              ))}
              <div className="student-logout">{logout}</div>
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </Modern.Provider>
  );
}
