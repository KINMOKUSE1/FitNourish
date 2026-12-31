import {useQuery} from "@tanstack/react-query";
import {api} from "../api";
import {checked} from "../requests";
import {Avatar,AvatarFallback} from "../../preview/ui/avatar";
import { useState, type ReactNode } from "react";
import { ChevronsUpDown, UserRound, KeyRound } from "lucide-react";
import type { Identity } from "../api";
import { Button } from "../../preview/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuItem,
} from "../../preview/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "../../preview/ui/dialog";
export type AccountView = "profile" | "password";
export function AccountMenu({
  me,
  brand,
  logout,
  render,
}: {
  me: Identity;
  brand: ReactNode;
  logout: ReactNode;
  render: (me: Identity, view: AccountView) => ReactNode;
}) {
  const [view, setView] = useState<AccountView>();
  const profile=useQuery({queryKey:["coach-profile",me.id],queryFn:async()=>checked(await api.GET("/api/v1/me/coach-profile"))});
  const name=profile.error?"教练":profile.data?.displayName||"教练";
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            aria-label="账号菜单"
            variant="ghost"
            className="account-trigger h-10 w-full justify-start gap-2 px-1.5"
          >
            <Avatar className="account-avatar size-6 shrink-0"><AvatarFallback>{name.slice(0,1)}</AvatarFallback></Avatar>
            <span className="account-caption min-w-0 flex-1 truncate text-left text-sm font-medium" title={name}>{name}</span>
            <ChevronsUpDown
              aria-hidden="true"
              className="account-caption size-4"
            />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          side="top"
          sideOffset={8}
          className="account-menu w-72 rounded-2xl p-2.5"
        >
          <DropdownMenuLabel className="flex items-center gap-3 px-2 py-3">
           <Avatar className="size-8"><AvatarFallback>{name.slice(0,1)}</AvatarFallback></Avatar>
           <span className="min-w-0"><span className="block truncate text-sm font-medium">{name}</span><span className="block truncate text-xs font-normal text-muted-foreground" title={me.email}>{me.email}</span></span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setView("profile")}>
            <UserRound aria-hidden="true" />
            教练公开资料
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setView("password")}>
            <KeyRound aria-hidden="true" />
            修改密码
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <div className="[&_button]:h-8 [&_button]:w-full [&_button]:justify-start [&_button]:border-0 [&_button]:bg-transparent [&_button]:px-2 [&_button]:shadow-none">
            {logout}
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog
        open={!!view}
        onOpenChange={(open) => {
          if (!open) setView(undefined);
        }}
      >
        <DialogContent
          className={
            "desk account-dialog max-h-[88dvh] overflow-y-auto " +
            (view === "profile" ? "sm:max-w-2xl" : "sm:max-w-md")
          }
        >
          {view === "password" && (
            <div className="account-dialog-brand">{brand}</div>
          )}
          <DialogTitle className="sr-only">
            {view === "profile" ? "编辑教练公开资料" : "修改账号密码"}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {view === "profile" ? "修改姓名、介绍和头像" : "更新当前账号密码"}
          </DialogDescription>
          {view && render(me, view)}
        </DialogContent>
      </Dialog>
    </>
  );
}
