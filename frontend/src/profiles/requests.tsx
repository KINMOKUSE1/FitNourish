import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { api, type ApiError, type Identity } from "../api";

export class ProfileFailure extends Error {
  code: string;
  fields?: ApiError["fields"];
  constructor(error: ApiError) {
    const text: Record<string, string> = {
      REVISION_CONFLICT:
        "档案已有新的版本。输入已保留，请重新载入已保存版本后核对。",
      RESOURCE_NOT_FOUND: "内容不存在或已无权访问。",
      RELATIONSHIP_CHANGED: "指导关系已经变化，请从学员名单重新进入。",
      MALFORMED_REQUEST: "请检查标出的字段，其他输入已保留。",
      ROLE_FORBIDDEN: "当前账号无权访问这些内容。",
      KEY_REUSED: "这次建议已发送，请核对后重新发送。",
    };
    super(text[error.code] ?? error.message);
    this.code = error.code;
    this.fields = error.fields;
  }
}
export function checked<T>(result: { data?: T; error?: ApiError }): T {
  if (result.error) throw new ProfileFailure(result.error);
  return result.data as T;
}
export function ErrorNotice({ error }: { error: unknown }) {
  const cache = useQueryClient();
  const navigate = useNavigate();
  useEffect(() => {
    if (
      error instanceof ProfileFailure &&
      ["SESSION_EXPIRED", "PASSWORD_CHANGE_REQUIRED"].includes(error.code)
    ) {
      cache.clear();
      navigate(error.code === "SESSION_EXPIRED" ? "/login" : "/password", {
        replace: true,
      });
    }
  }, [error, cache, navigate]);
  return error ? (
    <p role="alert">
      {error instanceof ProfileFailure
        ? error.message
        : "无法连接服务，请重试。"}
    </p>
  ) : null;
}
export function useMyProfile(me: Identity) {
  const query = useQuery({
    queryKey: ["student-profile", me.id],
    queryFn: async () => checked(await api.GET("/api/v1/me/profile")),
  });
  useRefreshOnFocus(query.refetch);
  return query;
}
export function useRefreshOnFocus(
  refetch: () => Promise<unknown>,
  enabled = true,
) {
  useEffect(() => {
    if (!enabled) return;
    const refresh = () => {
      if (document.visibilityState !== "hidden") void refetch();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [refetch, enabled]);
}
