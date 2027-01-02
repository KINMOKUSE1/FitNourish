import { useState, type ReactNode } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { useLoaderData, useLocation, useNavigate } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, ArrowRight, KeyRound } from "lucide-react";
import { Root as Label } from "@radix-ui/react-label";
import { Button } from "../../preview/ui/button";
import { api, type Identity } from "../api";
import { PasswordInput } from "../auth/PasswordInput";
import { accountError } from "../auth/errors";
import { useEditorExit } from "./useEditorExit";
const password = z
  .string()
  .min(1, "请填写密码")
  .max(1024, "密码最多1024个字符");
const schema = z
  .object({
    currentPassword: password,
    newPassword: password,
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, {
    path: ["confirm"],
    message: "两次新密码不一致",
  });
export function StudentPassword({
  cache,
  logout,
}: {
  cache: QueryClient;
  logout: ReactNode;
}) {
  const me = useLoaderData<Identity>(),
    navigate = useNavigate(),
    location = useLocation();
  const invited =
      new URLSearchParams(location.search).get("returnTo") === "/invite",
    inviteReturn = invited ? "&returnTo=%2Finvite" + location.hash : "";
  const [error, setError] = useState("");
  const {
    register,
    handleSubmit,
    setError: fieldError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: "", newPassword: "", confirm: "" },
  });
  const exit = useEditorExit(isDirty, isSubmitting, () =>
    navigate(invited ? "/invite" + location.hash : "/student/account"),
  );
  return (
    <div className="student-password-page">
      <div className="student-subpage-heading">
        {!me.mustChangePassword && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="返回账号设置"
            disabled={isSubmitting}
            onClick={() => exit.onOpenChange(false)}
          >
            <ArrowLeft size={21} />
          </Button>
        )}
        <h1>{me.mustChangePassword ? "设置你的登录密码" : "修改密码"}</h1>
      </div>
      <header>
        <span>
          <KeyRound size={27} />
        </span>
        <h2>
          {me.mustChangePassword
            ? "用新密码，开始记录进步"
            : "更新你的登录密码"}
        </h2>
        <p>
          {me.mustChangePassword
            ? "当前是临时密码，请先换成自己的密码。"
            : "保存后会退出登录，请使用新密码重新登录。"}
        </p>
        <small>{me.email}</small>
      </header>
      <form
        noValidate
        onSubmit={handleSubmit(async (values) => {
          setError("");
          try {
            const r = await api.PUT("/api/v1/me/password", {
              params: { header: { "X-FitNourish-Request": "web" } },
              body: {
                currentPassword: values.currentPassword,
                newPassword: values.newPassword,
              },
            });
            if (r.error) {
              if (r.error.code === "SESSION_EXPIRED") {
                cache.clear();
                navigate(
                  "/login" +
                    (invited ? "?returnTo=%2Finvite" + location.hash : ""),
                  { replace: true },
                );
                return;
              }
              if (r.error.code === "INVALID_PASSWORD")
                fieldError(
                  "currentPassword",
                  { message: accountError(r.error) },
                  { shouldFocus: true },
                );
              else if (r.error.code === "PASSWORD_UNCHANGED")
                fieldError(
                  "newPassword",
                  { message: accountError(r.error) },
                  { shouldFocus: true },
                );
              else setError(accountError(r.error));
              return;
            }
            cache.clear();
            navigate("/login?passwordChanged=1" + inviteReturn, {
              replace: true,
            });
          } catch {
            setError("无法连接服务，请重试。");
          }
        })}
      >
        <fieldset disabled={isSubmitting}>
          {(
            [
              {
                name: "currentPassword",
                label: me.mustChangePassword ? "当前临时密码" : "当前密码",
                auto: "current-password",
              },
              { name: "newPassword", label: "新密码", auto: "new-password" },
              { name: "confirm", label: "确认新密码", auto: "new-password" },
            ] as const
          ).map((field) => (
            <div className="student-account-field" key={field.name}>
              <Label htmlFor={`security-${field.name}`}>{field.label}</Label>
              <PasswordInput
                id={`security-${field.name}`}
                maxLength={1024}
                autoComplete={field.auto}
                disabled={isSubmitting}
                aria-invalid={!!errors[field.name]}
                aria-describedby={
                  errors[field.name]
                    ? `security-${field.name}-error`
                    : undefined
                }
                {...register(field.name)}
              />
              {errors[field.name] && (
                <p id={`security-${field.name}-error`} role="alert">
                  {errors[field.name]?.message}
                </p>
              )}
            </div>
          ))}
          {error && (
            <p role="alert" className="student-account-error">
              {error}
            </p>
          )}
          <Button className="student-primary w-full" disabled={isSubmitting}>
            {isSubmitting ? "正在保存…" : "保存新密码"}
            <ArrowRight size={18} />
          </Button>
        </fieldset>
      </form>
      {me.mustChangePassword && (
        <div className="student-security-logout">{logout}</div>
      )}
      {exit.confirmation}
    </div>
  );
}
