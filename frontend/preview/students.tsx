import "@fontsource-variable/noto-sans-sc";
import { createRoot } from "react-dom/client";
import {
  QueryClient,
  QueryClientProvider,
  useMutation,
  useQuery,
} from "@tanstack/react-query";
import { api, type Identity } from "../src/api";
import { checked, ApiFailure } from "../src/requests";
import { Frame } from "./frame";
import { DataTable } from "./components/data-table";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Avatar, AvatarImage, AvatarFallback } from "./ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { columns, toolbar } from "./student-table";
import { roster, writeIntent } from "./roster";

const client = new QueryClient({
  defaultOptions: { queries: { retry: false, gcTime: 0 } },
});

function Login() {
  const login = useMutation({
    mutationFn: async (form: FormData) =>
      checked(
        await api.POST("/api/v1/sessions", {
          ...writeIntent,
          body: {
            email: String(form.get("email")),
            password: String(form.get("password")),
            remember: false,
          },
        }),
      ),
    onSuccess: () => location.reload(),
  });
  return (
    <form
      className="mx-auto flex w-full max-w-sm flex-col gap-4 p-8"
      onSubmit={(e) => {
        e.preventDefault();
        login.mutate(new FormData(e.currentTarget));
      }}
    >
      <h2 className="text-2xl font-semibold tracking-tight">教练登录</h2>
      <Input
        name="email"
        required
        type="email"
        aria-label="邮箱"
        placeholder="邮箱"
        autoComplete="username"
      />
      <Input
        name="password"
        required
        type="password"
        aria-label="密码"
        placeholder="密码"
        autoComplete="current-password"
      />
      {login.isError && (
        <p role="alert" className="text-sm text-destructive">
          登录失败，请检查账号、密码和网络连接。
        </p>
      )}
      <Button disabled={login.isPending}>登录并查看名单</Button>
    </form>
  );
}

function CoachNav({
  me,
  name,
  logout,
}: {
  me: Identity;
  name: string;
  logout: () => void;
}) {
  const { data } = useQuery({
    queryKey: ["avatar", me.id],
    queryFn: async ({ signal }) =>
      checked(
        await api.GET("/api/v1/accounts/{accountId}/avatar", {
          signal,
          params: { path: { accountId: me.id } },
        }),
      ),
  });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="relative h-8 w-8 rounded-full"
          aria-label="教练菜单"
        >
          <Avatar className="h-9 w-9">
            {data?.id && (
              <AvatarImage
                alt={name}
                src={`/api/v1/avatars/${data.id}/content`}
              />
            )}
            <AvatarFallback>
              {Array.from(name).slice(0, 2).join("")}
            </AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56" align="end">
        <DropdownMenuLabel className="truncate">{name}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <a href="/coach/profile">教练资料</a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href="/coach/relationships">全部指导关系</a>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={logout}>退出登录</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Students() {
  const query = useQuery({
    queryKey: ["roster"],
    queryFn: ({ signal }) => roster(signal),
  });
  const logout = useMutation({
    mutationFn: async () =>
      checked(await api.DELETE("/api/v1/sessions/current", writeIntent)),
    onSuccess: () => location.reload(),
  });
  if (query.isFetching || logout.isPending)
    return (
      <p className="p-8 text-muted-foreground" role="status">
        {logout.isPending ? "正在退出…" : "正在核对指导关系与档案…"}
      </p>
    );
  if (
    query.error instanceof ApiFailure &&
    query.error.code === "SESSION_EXPIRED"
  )
    return <Login />;
  if (!query.data || query.isError || logout.isError)
    return (
      <div role="alert" className="flex items-center gap-4 p-8">
        {logout.isError
          ? "退出失败，请重试。"
          : "名单加载失败，请重新核对登录状态和指导关系。"}
        <Button variant="outline" onClick={() => location.reload()}>
          重新加载
        </Button>
      </div>
    );
  const { me, students, coachName } = query.data;
  if (me.mustChangePassword)
    return (
      <a className="p-8 underline" href="/password">
        请先修改密码
      </a>
    );
  if (!students)
    return (
      <div className="flex items-center gap-4 p-8">
        仅教练可查看学员名单。
        <Button onClick={() => logout.mutate()}>退出登录</Button>
      </div>
    );
  return (
    <div className="hidden h-full flex-1 flex-col gap-8 p-8 md:flex">
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h2 className="text-2xl font-semibold tracking-tight">学员名单</h2>
          <p className="text-muted-foreground">
            正在指导 {students.length} 名学员，可按训练和营养资料筛选。
          </p>
        </div>
        <div className="flex items-center gap-2">
          <CoachNav me={me} name={coachName} logout={() => logout.mutate()} />
        </div>
      </div>
      <DataTable
        columns={columns}
        data={students}
        rowId={(s) => s.id}
        toolbar={toolbar}
      />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <Frame>
      <Students />
    </Frame>
  </QueryClientProvider>,
);
