import { useState, type ReactNode } from "react";
import { ChevronsUpDown, UserRound, KeyRound } from "lucide-react";
import type { Identity } from "../api";
import { Button } from "../../preview/ui/button";
import { Avatar, AvatarFallback } from "../../preview/ui/avatar";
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
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            aria-label="账号菜单"
            variant="ghost"
            className="account-trigger h-auto w-full justify-start gap-2 px-2 py-3"
          >
            <Avatar className="size-8">
              <AvatarFallback>
                {me.email.slice(0, 1).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <span className="account-caption min-w-0 flex-1 text-left">
              <strong className="block text-sm font-medium">教练账号</strong>
              <span className="block truncate text-xs opacity-70">
                {me.email}
              </span>
            </span>
            <ChevronsUpDown
              aria-hidden="true"
              className="account-caption size-4"
            />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          side="top"
          sideOffset={12}
          className="account-menu w-64 rounded-xl p-2"
        >
          <DropdownMenuLabel className="truncate text-xs font-normal text-muted-foreground">
            {me.email}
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
