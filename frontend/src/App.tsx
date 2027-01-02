import { StudentToday } from "./student/Today";
import { AccountIdentity, useAccountIdentity } from "./coach/AccountIdentity";
import { Workspace } from "./coach/Workspace";
import { Dashboard, Students, Overview } from "./coach/Pages";
import {
  draftQuery,
  versionQuery,
  draftsQuery,
  profileQuery,
  measurementsQuery,
  goalsQuery,
} from "./private-queries";
import { ApiFailure, ErrorNotice } from "./requests";
import { photosQuery } from "./photos/queries";
import { workoutQuery, workoutsQuery } from "./workouts/queries";
import { nutritionDayQuery, mealsQuery } from "./meals/queries";
import { progressQuery } from "./progress/queries";
import { inboxQuery, messagesQuery, conversationThreadQuery } from "./messages/queries";
import { businessToday } from "./plans/types";
import { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createBrowserRouter,
  createMemoryRouter,
  RouterProvider,
  redirect,
  useLoaderData,
  Link,
  useNavigate,
  useSearchParams,
  useLocation,
  useRouteError,
  type LoaderFunctionArgs,
} from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, type Identity, type ApiError } from "./api";
import { Input, Button } from "./ui";
import { AdminAccountsPage } from "./AdminAccounts";
import { BodyPage } from "./Metrics";
import { LibraryPage } from "./Library";
import {
  CoachStudentProfilePage,
  PrivateNotePage,
  ProfileSummary,
} from "./Profiles";
import {
  RelationsPage,
  CoachProfile,
  InvitationsPage,
  NotificationsPage,
} from "./Relationships";
const writeIntent = {
  params: { header: { "X-FitNourish-Request": "web" as const } },
};
const homes = { coach: "/coach", student: "/student", admin: "/admin" };
const titles = { coach: "教练", student: "学员", admin: "管理员" };
const messages: Record<string, string> = {
  EMAIL_TAKEN: "该邮箱已注册，请直接登录。",
  INVALID_CREDENTIALS: "邮箱或密码不正确。",
  SESSION_EXPIRED: "登录已过期，请重新登录。",
  INVALID_PASSWORD: "当前密码不正确。",
  PASSWORD_UNCHANGED: "新密码必须与临时凭据不同。",
};
function errorText(error: ApiError) {
  return messages[error.code] ?? error.message;
}
export function App({ initialEntries }: { initialEntries?: string[] }) {
  const [state] = useState(() => {
    const cache = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 0 } },
    });
    let activeIdentity: string | undefined;
    function rememberIdentity(me: Identity | null) {
      const changed = activeIdentity !== undefined && activeIdentity !== me?.id;
      if (activeIdentity !== me?.id) {
        cache.removeQueries({ predicate: (q) => q.queryKey[0] !== "identity" });
        activeIdentity = me?.id;
      }
      return changed;
    }
    async function identity(returnToPassword = false) {
      try {
        return await cache.fetchQuery({
          queryKey: ["identity"],
          queryFn: async () => {
            const r = await api.GET("/api/v1/me");
            if (!r.data)
              throw new Error(
                r.error?.code === "SESSION_EXPIRED" ? "expired" : "network",
              );
            rememberIdentity(r.data);
            return r.data;
          },
        });
      } catch (error) {
        cache.clear();
        if (error instanceof Error && error.message === "expired")
          throw redirect(
            returnToPassword ? "/login?returnTo=%2Fpassword" : "/login",
          );
        throw error;
      }
    }
    async function protect(role?: Identity["role"]) {
      const me = await identity(!role);
      if (me.mustChangePassword && role) throw redirect("/password");
      if (role && me.role !== role) throw redirect(homes[me.role]);
      return me;
    }
    const pages = [
      {
        path: "/coach/students",
        loader: () => protect("coach"),
        element: <Students />,
        errorElement: <Failure />,
      },
      {
        path: "/coach/students/:studentId/overview",
        loader: () => protect("coach"),
        element: <Overview />,
        errorElement: <Failure />,
      },
      ...(["student", "coach"] as const).map((role) => ({
        path:
          role === "student"
            ? "/student/progress"
            : "/coach/students/:studentId/progress",
        loader: async ({ params, request }: LoaderFunctionArgs) => {
          const me = await protect(role);
          const search = new URL(request.url).searchParams;
          const options = progressQuery(
            me.id,
            params.studentId ?? me.id,
            search.get("days") === "30" ? 30 : 7,
            search.get("relationshipId") ?? undefined,
          );
          await cache.cancelQueries({
            queryKey: options.queryKey,
            exact: true,
          });
          await cache.fetchQuery(options);
          return me;
        },
        lazy: async () => ({
          Component: role === "student" ? (await import("./student/StudentProgress")).StudentProgress : (await import("./progress/ProgressPage")).ProgressPage,
        }),
        errorElement: <Failure />,
      })),
      ...(["student", "coach"] as const).map((role) => ({
        path:
          role === "student"
            ? "/student/meals"
            : "/coach/students/:studentId/meals",
        loader: async ({ params, request }: LoaderFunctionArgs) => {
          const me = await protect(role);
          const search = new URL(request.url).searchParams;
          const options = mealsQuery(
            me.id,
            params.studentId ?? me.id,
            search.get("relationshipId") ?? undefined,
          );
          await cache.cancelQueries({
            queryKey: options.queryKey,
            exact: true,
          });
          await cache.fetchInfiniteQuery(options);
          return me;
        },
        lazy: async () => ({
          Component: (await import("./meals/HistoryPage")).MealHistory,
        }),
        errorElement: <Failure />,
      })),
      ...(["student", "coach"] as const).map((role) => ({
        path:
          role === "student"
            ? "/student/nutrition"
            : "/coach/students/:studentId/nutrition",
        loader: async ({ params, request }: LoaderFunctionArgs) => {
          const me = await protect(role);
          const search = new URL(request.url).searchParams;
          const options = nutritionDayQuery(
            me.id,
            params.studentId ?? me.id,
            search.get("day") ?? businessToday(),
            search.get("relationshipId") ?? undefined,
          );
          await cache.cancelQueries({
            queryKey: options.queryKey,
            exact: true,
          });
          await cache.fetchQuery(options);
          return me;
        },
        lazy: async () => ({
          Component: (await import("./meals/NutritionDayPage"))
            .NutritionDayPage,
        }),
        errorElement: <Failure />,
      })),
      {
        path: "/student/workouts/new",
        loader: () => protect("student"),
        lazy: async () => ({
          Component: (await import("./student/StudentNewWorkout"))
            .StudentNewWorkout,
        }),
        errorElement: <Failure />,
      },
      ...(["student", "coach"] as const).map((role) => ({
        path:
          role === "student"
            ? "/student/workouts"
            : "/coach/students/:studentId/workouts",
        loader: async ({ params, request }: LoaderFunctionArgs) => {
          const me = await protect(role);
          const options = workoutsQuery(
            me.id,
            params.studentId ?? me.id,
            new URL(request.url).searchParams.get("relationshipId") ??
              undefined,
            new URL(request.url).searchParams.get("exerciseId") ?? undefined,
          );
          await cache.cancelQueries({
            queryKey: options.queryKey,
            exact: true,
          });
          await cache.fetchInfiniteQuery(options);
          return me;
        },
        lazy: async () => ({
          Component:
            role === "student"
              ? (await import("./student/StudentWorkoutHistory")).StudentWorkoutHistory
              : (await import("./workouts/HistoryPage")).WorkoutHistory,
        }),
        errorElement: <Failure />,
      })),
      ...(["student", "coach"] as const).map((role) => ({
        path: `/${role}/workouts/:workoutId`,
        loader: async ({ params }: LoaderFunctionArgs) => {
          const me = await protect(role);
          const options = workoutQuery(me.id, params.workoutId ?? "");
          await cache.cancelQueries({
            queryKey: options.queryKey,
            exact: true,
          });
          await cache.fetchQuery(options);
          return me;
        },
        lazy: async () => ({
          Component: (await import("./workouts/WorkoutPage")).WorkoutPage,
        }),
        errorElement: <Failure />,
      })),
      ...(["student", "coach"] as const).map((role) => ({
        path:
          role === "student"
            ? "/student/photos"
            : "/coach/students/:studentId/photos",
        loader: async ({ params, request }: LoaderFunctionArgs) => {
          const me = await protect(role);
          const options = photosQuery(
            me.id,
            params.studentId ?? me.id,
            new URL(request.url).searchParams.get("relationshipId") ??
              undefined,
          );
          await cache.cancelQueries({
            queryKey: options.queryKey,
            exact: true,
          });
          await cache.fetchInfiniteQuery(options);
          return me;
        },
        lazy: async () => ({
          Component: role === "student" ? (await import("./student/StudentPhotos")).StudentPhotos : (await import("./photos/PhotosPage")).PhotosPage,
        }),
        errorElement: <Failure />,
      })),
      {
        path: "/coach/templates",
        loader: () => protect("coach"),
        lazy: async () => ({
          Component: (await import("./plans/TemplatesPage")).TemplatesPage,
        }),
        errorElement: <Failure />,
      },
      {
        path: "/coach/students/:studentId/plans",
        loader: async ({ params, request }: LoaderFunctionArgs) => {
          const me = await protect("coach");
          const relationshipId =
            new URL(request.url).searchParams.get("relationshipId") ??
            undefined;
          const list = draftsQuery(
            me.id,
            params.studentId ?? "",
            relationshipId,
          );
          const profile = profileQuery(
            me.id,
            params.studentId ?? "",
            relationshipId,
          );
          await Promise.all([
            cache.cancelQueries({ queryKey: list.queryKey, exact: true }),
            cache.cancelQueries({ queryKey: profile.queryKey, exact: true }),
          ]);
          await Promise.all([
            cache.fetchInfiniteQuery(list),
            cache.fetchQuery(profile),
          ]);
          return me;
        },
        lazy: async () => ({
          Component: (await import("./plans/CoachPlansPage")).CoachPlansPage,
        }),
        errorElement: <Failure />,
      },
      ...(["coach", "student"] as const).flatMap((role) => [
        {
          path: `/${role}/messages`,
          loader: async ({ request }: LoaderFunctionArgs) => {
            const me = await protect(role);
            const kind = new URL(request.url).searchParams.get("kind") === "feedback"
              ? "feedback" : "private";
            const options = inboxQuery(me.id, kind);
            await cache.cancelQueries({
              queryKey: options.queryKey,
              exact: true,
            });
            await cache.fetchInfiniteQuery(options);
            return me;
          },
          lazy: async () => ({
            Component: role === "student"
              ? (await import("./student/StudentMessages")).StudentMessages
              : (await import("./messages/Pages")).InboxPage,
          }),
          errorElement: <Failure />,
        },
        {
          path: `/${role}/conversations/:conversationId`,
          loader: async ({ params }: LoaderFunctionArgs) => {
            const me = await protect(role);
            const options = role === "student"
              ? conversationThreadQuery(me.id, params.conversationId ?? "", "student")
              : messagesQuery(me.id, params.conversationId ?? "");
            await cache.cancelQueries({
              queryKey: options.queryKey,
              exact: true,
            });
            if (role === "student") await cache.fetchInfiniteQuery(conversationThreadQuery(me.id, params.conversationId ?? "", "student"));
            else await cache.fetchInfiniteQuery(messagesQuery(me.id, params.conversationId ?? ""));
            return me;
          },
          lazy: async () => ({
            Component: role === "student"
              ? (await import("./student/StudentConversation")).StudentConversation
              : (await import("./messages/Pages")).ConversationPage,
          }),
          errorElement: <Failure />,
        },
      ]),
      ...(["coach", "student"] as const).map((role) => ({
        path: `/${role}/plan-versions/:versionId`,
        loader: async ({ params }: LoaderFunctionArgs) => {
          const me = await protect(role);
          const options = versionQuery(me.id, params.versionId ?? "");
          await cache.cancelQueries({
            queryKey: options.queryKey,
            exact: true,
          });
          await cache.fetchQuery(options);
          return me;
        },
        lazy: async () => ({
          Component: role === "student"
            ? (await import("./student/StudentPlanVersion")).StudentPlanVersion
            : (await import("./plans/VersionPage")).VersionPage,
        }),
        errorElement: <Failure />,
      })),
      {
        path: "/coach/drafts/:draftId",
        loader: async ({ params }: LoaderFunctionArgs) => {
          const me = await protect("coach");
          const options = draftQuery(me.id, params.draftId ?? "");
          await cache.cancelQueries({
            queryKey: options.queryKey,
            exact: true,
          });
          await cache.fetchQuery(options);
          return me;
        },
        lazy: async () => ({
          Component: (await import("./plans/DraftPage")).DraftPage,
        }),
        errorElement: <Failure />,
      },
      {
        path: "/student/calendar",
        loader: () => protect("student"),
        lazy: async () => ({
          Component: (await import("./student/StudentCalendar")).StudentCalendar,
        }),
        errorElement: <Failure />,
      },
      ...(["admin", "coach", "student"] as const).flatMap((role) =>
        (["exercises", "foods"] as const).map((kind) => ({
          path: `/${role}/library/${kind}`,
          loader: () => protect(role),
          ...(role === "student"
            ? {
                lazy: async () => ({
                  Component: kind === "exercises"
                    ? (await import("./student/StudentLibrary")).StudentExerciseLibrary
                    : (await import("./student/StudentLibrary")).StudentFoodLibrary,
                }),
              }
            : { element: <LibraryPage kind={kind} /> }),
          errorElement: <Failure />,
        })),
      ),
      {
        path: "/student/body",
        loader: () => protect("student"),
        lazy: async () => ({ Component: (await import("./student/StudentBody")).StudentBody }),
        errorElement: <Failure />,
      },
      {
        path: "/coach/students/:studentId/body",
        loader: async ({ params, request }: LoaderFunctionArgs) => {
          const me = await protect("coach");
          const relationshipId =
            new URL(request.url).searchParams.get("relationshipId") ??
            undefined;
          const measures = measurementsQuery(
            me.id,
            params.studentId ?? "",
            relationshipId,
            "weight_kg",
          );
          const goals = goalsQuery(
            me.id,
            params.studentId ?? "",
            relationshipId,
          );
          await Promise.all([
            cache.cancelQueries({ queryKey: measures.queryKey, exact: true }),
            cache.cancelQueries({ queryKey: goals.queryKey, exact: true }),
          ]);
          await Promise.all([
            cache.fetchInfiniteQuery(measures),
            cache.fetchInfiniteQuery(goals),
          ]);
          return me;
        },
        element: <BodyPage />,
        errorElement: <Failure />,
      },
      {
        path: "/coach/students/:studentId/profile",
        loader: async ({ params, request }: LoaderFunctionArgs) => {
          const me = await protect("coach");
          const options = profileQuery(
            me.id,
            params.studentId ?? "",
            new URL(request.url).searchParams.get("relationshipId") ??
              undefined,
          );
          await cache.cancelQueries({
            queryKey: options.queryKey,
            exact: true,
          });
          await cache.fetchQuery(options);
          return me;
        },
        element: <CoachStudentProfilePage />,
        errorElement: <Failure />,
      },
      {
        path: "/coach/relationships/:relationshipId/note",
        loader: () => protect("coach"),
        element: <PrivateNotePage />,
        errorElement: <Failure />,
      },
      {
        path: "/student/profile",
        loader: () => protect("student"),
        lazy: async () => ({
          Component: (await import("./student/StudentProfile")).StudentProfile,
        }),
        errorElement: <Failure />,
      },
      {
        path: "/admin/accounts",
        loader: () => protect("admin"),
        element: <AdminAccountsPage cache={cache} />,
        errorElement: <Failure />,
      },
      {
        path: "/invite",
        loader: async () => {
          const r = await api.GET("/api/v1/me");
          rememberIdentity(r.data ?? null);
          return r.data ?? null;
        },
        lazy: async () => ({
          Component: (await import("./student/StudentInvite")).StudentInvite,
        }),
        errorElement: <Failure />,
      },
      ...(["coach", "student", "admin"] as const).flatMap((role) => [
        {
          path: `${homes[role]}/relationships`,
          loader: () => protect(role),
          ...(role === "student"
            ? {
                lazy: async () => ({
                  Component: (await import("./student/StudentCoach")).StudentCoach,
                }),
              }
            : { element: <RelationsPage key={role} cache={cache} /> }),
          errorElement: <Failure />,
        },
        ...(role !== "admin"
          ? [
              {
                path: `${homes[role]}/notifications`,
                loader: () => protect(role),
                element: <NotificationsPage />,
                errorElement: <Failure />,
              },
            ]
          : []),
      ]),
      {
        path: "/coach/profile",
        loader: () => protect("coach"),
        element: <CoachProfile />,
        errorElement: <Failure />,
      },
      {
        path: "/coach/invitations",
        loader: () => protect("coach"),
        element: <InvitationsPage />,
        errorElement: <Failure />,
      },
      {
        path: "/password",
        loader: () => protect(),
        element: <PasswordPage cache={cache} />,
        errorElement: <Failure />,
      },
      {
        path: "/login",
        element: <Auth key="login" register={false} cache={cache} />,
      },
      {
        path: "/register",
        element: <Auth key="register" register cache={cache} />,
      },
      ...(["coach", "student", "admin"] as const).map((role) => ({
        path: homes[role],
        loader: () => protect(role),
        element: <Home cache={cache} />,
        errorElement: <Failure />,
      })),
      {
        path: "*",
        loader: async () => {
          const me = await identity();
          return redirect(homes[me.role]);
        },
        errorElement: <Failure />,
      },
    ];
    const routes = [
      {
        element: (
          <Workspace
            logout={<Logout cache={cache} />}
            accountForms={(me, view) => (
              <AccountIdentity.Provider value={me}>
                {view === "profile" ? (
                  <CoachProfile />
                ) : (
                  <Password cache={cache} embedded />
                )}
              </AccountIdentity.Provider>
            )}
          />
        ),
        children: pages,
      },
    ];
    return {
      cache,
      router: initialEntries
        ? createMemoryRouter(routes, { initialEntries })
        : createBrowserRouter(routes),
    };
  });
  useEffect(() => {
    const verify = () => {
      if (document.visibilityState === "hidden") return;
      if (
        ["/coach", "/student", "/admin", "/password", "/invite"].some((path) =>
          state.router.state.location.pathname.startsWith(path),
        )
      )
        state.router.revalidate();
    };
    window.addEventListener("focus", verify);
    document.addEventListener("visibilitychange", verify);
    return () => {
      window.removeEventListener("focus", verify);
      document.removeEventListener("visibilitychange", verify);
    };
  }, [state]);
  return (
    <QueryClientProvider client={state.cache}>
      <RouterProvider router={state.router} />
    </QueryClientProvider>
  );
}
function Failure() {
  const error = useRouteError();
  if (error instanceof ApiFailure)
    return (
      <section className="card">
        <h1>无法访问这项内容</h1>
        <ErrorNotice error={error} />
        <a href="/">返回首页</a>
      </section>
    );
  return (
    <section className="card">
      <h1>暂时无法连接服务</h1>
      <p role="alert">请检查网络后重新加载页面。</p>
      <a href="/">重新加载</a>
    </section>
  );
}
const credentials = z.object({
  email: z.email("请输入有效邮箱"),
  password: z.string().min(1, "请输入密码"),
  confirm: z.string(),
  role: z.enum(["student", "coach"]),
  remember: z.boolean(),
});
function Auth({ register, cache }: { register: boolean; cache: QueryClient }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const location = useLocation();
  const isInvitation = params.get("returnTo") === "/invite";
  const inviteHash = isInvitation ? location.hash : "";
  const inviteReturn = isInvitation ? "?returnTo=%2Finvite" + inviteHash : "";
  const [message, setMessage] = useState("");
  const {
    register: field,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(
      credentials.refine((v) => !register || v.password === v.confirm, {
        message: "两次密码不一致",
        path: ["confirm"],
      }),
    ),
    defaultValues: {
      email: "",
      password: "",
      confirm: "",
      role: "student" as "student" | "coach",
      remember: false,
    },
  });
  const submit = handleSubmit(async (values) => {
    setMessage("");
    try {
      if (register) {
        const r = await api.POST("/api/v1/accounts", {
          ...writeIntent,
          body: {
            email: values.email,
            password: values.password,
            role: values.role,
          },
        });
        if (r.error) {
          setMessage(errorText(r.error));
          return;
        }
        navigate(
          "/login?registered=1" +
            (isInvitation ? "&returnTo=%2Finvite" + inviteHash : ""),
          { replace: true },
        );
      } else {
        const r = await api.POST("/api/v1/sessions", {
          ...writeIntent,
          body: {
            email: values.email,
            password: values.password,
            remember: values.remember,
          },
        });
        if (r.error) {
          setMessage(errorText(r.error));
          return;
        }
        cache.clear();
        navigate(
          r.data.mustChangePassword || params.get("returnTo") === "/password"
            ? "/password" + inviteReturn
            : isInvitation && r.data.role === "student"
              ? "/invite" + inviteHash
              : homes[r.data.role],
          {
            replace: true,
          },
        );
      }
    } catch {
      setMessage("无法连接服务，请重试。");
    }
  });
  return (
    <section className="card">
      <h1>{register ? "创建账号" : "欢迎回来"}</h1>
      <p>
        {register ? "选择身份后将固定使用该角色。" : "登录后继续你的健康计划。"}
      </p>
      {!register &&
        (params.has("registered") || params.has("passwordChanged")) && (
          <p role="status">
            {params.has("registered")
              ? "注册成功，请登录。"
              : "密码已修改，请重新登录。"}
          </p>
        )}
      <FormErrors messages={[message]} />
      <form onSubmit={submit} noValidate>
        <Input
          id="email"
          label="邮箱"
          type="email"
          autoComplete="email"
          {...field("email")}
        />
        <Input
          id="password"
          label="密码"
          type="password"
          autoComplete={register ? "new-password" : "current-password"}
          {...field("password")}
        />
        {register ? (
          <>
            <Input
              id="confirm"
              label="确认密码"
              type="password"
              autoComplete="new-password"
              {...field("confirm")}
            />
            <div className="field">
              <label htmlFor="role">注册身份</label>
              <select id="role" {...field("role")}>
                <option value="student">学员</option>
                <option value="coach">教练</option>
              </select>
            </div>
          </>
        ) : (
          <label className="check">
            <input type="checkbox" {...field("remember")} />
            记住登录
          </label>
        )}
        <FormErrors messages={Object.values(errors).map((e) => e.message)} />
        <Button disabled={isSubmitting}>
          {register ? "注册账号" : "登录"}
        </Button>
      </form>
      <p>
        {register ? "已有账号？" : "还没有账号？"}{" "}
        <Link to={(register ? "/login" : "/register") + inviteReturn}>
          {register ? "前往登录" : "创建账号"}
        </Link>
      </p>
    </section>
  );
}
function Home({ cache }: { cache: QueryClient }) {
  const me = useLoaderData<Identity>();
  if (me.role === "coach") return <Dashboard />;
  if (me.role === "student") return <StudentToday />;
  return <PersonalHome cache={cache} />;
}
function PersonalHome({ cache }: { cache: QueryClient }) {
  const me = useLoaderData<Identity>();

  return (
    <section className="card home">
      <span className="role">{titles[me.role]}</span>
      <h1>{titles[me.role]}首页</h1>
      <p>{me.email}</p>
      <p>账号信息与安全设置</p>
      {me.role === "student" && <ProfileSummary />}

      <nav className="actions" aria-label="业务导航">
        {me.role === "student" && (
          <Link to="/student/calendar">日历与我的计划</Link>
        )}
        {me.role === "student" && <Link to="/student/photos">进度照片</Link>}
        {me.role === "student" && <Link to="/student/progress">进度比较</Link>}
        {me.role === "student" && (
          <Link to="/student/nutrition">实际饮食与每日汇总</Link>
        )}
        {me.role === "student" && (
          <Link to="/student/workouts">实际训练与自主记录</Link>
        )}
        <Link to={`${homes[me.role]}/library/exercises`}>动作库</Link>
        <Link to={`${homes[me.role]}/library/foods`}>食物库</Link>
        <Link to={`${homes[me.role]}/relationships`}>
          {me.role === "admin" ? "关系状态" : "我的教练"}
        </Link>
        {me.role !== "admin" && (
          <Link to={`${homes[me.role]}/messages`}>消息与记录反馈</Link>
        )}
        {me.role !== "admin" && (
          <Link to={`${homes[me.role]}/notifications`}>关系通知</Link>
        )}
      </nav>
      <div className="actions">
        {me.role === "admin" && <Link to="/admin/accounts">账号管理</Link>}
        <Link to="/password">修改密码</Link>
        <Logout cache={cache} />
      </div>
    </section>
  );
}

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "请输入当前密码"),
    newPassword: z.string().min(1, "请输入新密码"),
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, {
    path: ["confirm"],
    message: "两次新密码不一致",
  });
function Password({
  cache,
  embedded = false,
}: {
  cache: QueryClient;
  embedded?: boolean;
}) {
  const me = useAccountIdentity();
  const navigate = useNavigate();
  const location = useLocation();
  const inviteReturn =
    new URLSearchParams(location.search).get("returnTo") === "/invite"
      ? "&returnTo=%2Finvite" + location.hash
      : "";
  const [message, setMessage] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(passwordSchema) });
  return (
    <section className="card">
      <h1>修改密码</h1>
      <p>
        {me.mustChangePassword
          ? "当前使用临时凭据，请先修改密码。"
          : "修改后所有会话将退出，请使用新密码重新登录。"}
      </p>
      <FormErrors messages={[message]} />
      <form
        noValidate
        onSubmit={handleSubmit(async (v) => {
          try {
            const r = await api.PUT("/api/v1/me/password", {
              ...writeIntent,
              body: {
                currentPassword: v.currentPassword,
                newPassword: v.newPassword,
              },
            });
            if (r.error) {
              if (r.error.code === "SESSION_EXPIRED") {
                cache.clear();
                navigate(
                  "/login" +
                    (inviteReturn ? "?returnTo=%2Finvite" + location.hash : ""),
                  { replace: true },
                );
                return;
              }
              setMessage(errorText(r.error));
              return;
            }
            cache.clear();
            navigate("/login?passwordChanged=1" + inviteReturn, { replace: true });
          } catch {
            setMessage("无法连接服务，请重试。");
          }
        })}
      >
        <Input
          id="currentPassword"
          label="当前密码"
          type="password"
          autoComplete="current-password"
          {...register("currentPassword")}
        />
        <Input
          id="newPassword"
          label="新密码"
          type="password"
          autoComplete="new-password"
          {...register("newPassword")}
        />
        <Input
          id="confirmPassword"
          label="确认新密码"
          type="password"
          autoComplete="new-password"
          {...register("confirm")}
        />
        <FormErrors messages={Object.values(errors).map((e) => e.message)} />
        <Button disabled={isSubmitting}>保存新密码</Button>
      </form>
      {!embedded && <Logout cache={cache} />}
      {!embedded && !me.mustChangePassword && (
        <p>
          <Link to={homes[me.role]}>返回首页</Link>
        </p>
      )}
    </section>
  );
}

function Logout({ cache }: { cache: QueryClient }) {
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <>
      {error && <p role="alert">{error}</p>}{" "}
      <Button
        aria-label="退出登录"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const r = await api.DELETE("/api/v1/sessions/current", writeIntent);
            if (r.error) {
              setError(errorText(r.error));
              return;
            }
            cache.clear();
            navigate("/login", { replace: true });
          } catch {
            setError("退出失败，请重试。");
          } finally {
            setBusy(false);
          }
        }}
      >
        退出登录
      </Button>
    </>
  );
}

function PasswordPage({ cache }: { cache: QueryClient }) {
  const me = useLoaderData<Identity>();
  return <Password key={me.id} cache={cache} />;
}

function FormErrors({ messages }: { messages: (string | undefined)[] }) {
  return (
    <>
      {messages.filter(Boolean).map((message, index) => (
        <p role="alert" key={index}>
          {message}
        </p>
      ))}
    </>
  );
}
