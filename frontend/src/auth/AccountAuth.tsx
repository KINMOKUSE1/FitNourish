import { useState } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowRight, Check } from "lucide-react";
import { Root as Label } from "@radix-ui/react-label";
import { Button } from "../../preview/ui/button";
import { Input } from "../../preview/ui/input";
import { Checkbox } from "../../preview/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../preview/ui/select";
import { api } from "../api";
import { Brand } from "../Brand";
import { accountError } from "./errors";
import { PasswordInput } from "./PasswordInput";
const homes = { coach: "/coach", student: "/student", admin: "/admin" };
const writeIntent = {
  params: { header: { "X-FitNourish-Request": "web" as const } },
};
const credentials = z.object({
  email: z.string().trim().pipe(z.email("请输入有效邮箱")),
  password: z.string().min(1, "请输入密码").max(1024, "密码最多1024个字符"),
  confirm: z.string(),
  role: z.enum(["student", "coach"]),
  remember: z.boolean(),
});
export function Auth({
  register,
  cache,
}: {
  register: boolean;
  cache: QueryClient;
}) {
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
    control,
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
          setMessage(accountError(r.error));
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
          setMessage(accountError(r.error));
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
    <div className="student-auth-page">
      <header>
        <Brand />
        <h1>{register ? "从今天开始，记录进步" : "欢迎回来"}</h1>
        <p>
          {isInvitation
            ? "登录账号，继续查看教练邀请"
            : register
              ? "训练、饮食与每一点变化，都在这里"
              : "继续你的训练与营养计划"}
        </p>
      </header>
      {!register &&
        (params.has("registered") || params.has("passwordChanged")) && (
          <p className="student-auth-notice" role="status">
            <Check size={17} />
            {params.has("registered")
              ? "注册成功，请登录"
              : "密码已更新，请重新登录"}
          </p>
        )}
      <form onSubmit={submit} noValidate>
        <fieldset disabled={isSubmitting}>
          <div className="student-account-field">
            <Label htmlFor="account-email">邮箱</Label>
            <Input
              id="account-email"
              className="h-12 bg-white text-base md:text-base"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="输入你的邮箱"
              maxLength={320}
              aria-invalid={!!errors.email}
              aria-describedby={
                errors.email ? "account-email-error" : undefined
              }
              {...field("email")}
            />
            {errors.email && (
              <p id="account-email-error" role="alert">
                {errors.email.message}
              </p>
            )}
          </div>
          <div className="student-account-field">
            <Label htmlFor="account-password">密码</Label>
            <PasswordInput
              id="account-password"
              autoComplete={register ? "new-password" : "current-password"}
              maxLength={1024}
              placeholder={register ? "设置登录密码" : "输入密码"}
              disabled={isSubmitting}
              aria-invalid={!!errors.password}
              aria-describedby={
                errors.password ? "account-password-error" : undefined
              }
              {...field("password")}
            />
            {errors.password && (
              <p id="account-password-error" role="alert">
                {errors.password.message}
              </p>
            )}
          </div>
          {register ? (
            <>
              <div className="student-account-field">
                <Label htmlFor="account-confirm">确认密码</Label>
                <PasswordInput
                  id="account-confirm"
                  autoComplete="new-password"
                  maxLength={1024}
                  placeholder="再次输入密码"
                  disabled={isSubmitting}
                  aria-invalid={!!errors.confirm}
                  aria-describedby={
                    errors.confirm ? "account-confirm-error" : undefined
                  }
                  {...field("confirm")}
                />
                {errors.confirm && (
                  <p id="account-confirm-error" role="alert">
                    {errors.confirm.message}
                  </p>
                )}
              </div>
              <div className="student-account-field">
                <Label htmlFor="account-role">使用身份</Label>
                <Controller
                  name="role"
                  control={control}
                  render={({ field: role }) => (
                    <Select
                      name={role.name}
                      value={role.value}
                      onValueChange={role.onChange}
                      disabled={isSubmitting}
                    >
                      <SelectTrigger
                        id="account-role"
                        ref={role.ref}
                        onBlur={role.onBlur}
                        className="h-12 w-full bg-white text-base"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="student">
                          学员 · 记录训练与饮食
                        </SelectItem>
                        <SelectItem value="coach">教练 · 指导学员</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
                <small>注册后身份固定，请选择你的使用方式。</small>
              </div>
            </>
          ) : (
            <div className="student-auth-remember">
              <Controller
                name="remember"
                control={control}
                render={({ field: remember }) => (
                  <Checkbox
                    id="account-remember"
                    checked={remember.value}
                    onCheckedChange={(value) =>
                      remember.onChange(value === true)
                    }
                    onBlur={remember.onBlur}
                    ref={remember.ref}
                    disabled={isSubmitting}
                  />
                )}
              />
              <Label htmlFor="account-remember">记住登录</Label>
            </div>
          )}
          {message && (
            <p className="student-account-error" role="alert">
              {message}
            </p>
          )}
          <Button className="student-primary w-full" disabled={isSubmitting}>
            {isSubmitting
              ? register
                ? "正在创建…"
                : "正在登录…"
              : register
                ? "创建账号"
                : "登录"}
            <ArrowRight size={19} />
          </Button>
        </fieldset>
      </form>
      <p className="student-auth-switch">
        {register ? "已有账号？" : "还没有账号？"}
        <Link to={(register ? "/login" : "/register") + inviteReturn}>
          {register ? "前往登录" : "创建账号"}
        </Link>
      </p>
    </div>
  );
}
