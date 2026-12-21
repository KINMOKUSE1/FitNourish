import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { type ApiError } from "./api";

export class ApiFailure extends Error {
  code: string;
  fields?: ApiError["fields"];
  constructor(error: ApiError) {
    const text: Record<string, string> = {
      REVISION_CONFLICT:
        "数据已有新的版本。输入已保留，请重新载入已保存版本后核对。",
      RESOURCE_NOT_FOUND: "内容不存在或已无权访问。",
      RELATIONSHIP_CHANGED: "指导关系已经变化，请从学员名单重新进入。",
      MALFORMED_REQUEST: "请检查标出的字段，其他输入已保留。",
      ROLE_FORBIDDEN: "当前账号无权访问这些内容。",
      KEY_REUSED: "这次请求的内容已变化，请核对后重新提交。",
      GOAL_CHANGED: "目标已有新阶段。输入已保留，请重新载入当前目标后核对。",
      GOAL_START_CONFLICT: "新阶段不能早于当前阶段的开始日期。",
      GOAL_STAGE_REQUIRED: "请到身体测量与阶段目标页面调整目标，保留历史阶段。",
      IMMUTABLE_METRIC: "不能改变测量指标，请新增一条测量。",
      LIBRARY_DUPLICATE: "已有同名、同生熟状态的食物，请编辑现有条目。",
      LIBRARY_NAME_TOO_LONG: "名称标准化后过长，请缩短名称。",
    };
    super(text[error.code] ?? error.message);
    this.code = error.code;
    this.fields = error.fields;
  }
}
export function checked<T>(result: { data?: T; error?: ApiError }): T {
  if (result.error) throw new ApiFailure(result.error);
  return result.data as T;
}
export function useRequestKey() {
  const attempt = useRef({ fingerprint: "", key: "" });
  return {
    keyFor(body: object) {
      const fingerprint = JSON.stringify(body);
      if (attempt.current.fingerprint !== fingerprint)
        attempt.current = { fingerprint, key: crypto.randomUUID() };
      return attempt.current.key;
    },
    resetKey() {
      attempt.current = { fingerprint: "", key: "" };
    },
  };
}
export function isAccessFailure(error: unknown) {
  return (
    error instanceof ApiFailure &&
    [
      "SESSION_EXPIRED",
      "PASSWORD_CHANGE_REQUIRED",
      "ROLE_FORBIDDEN",
      "RESOURCE_NOT_FOUND",
      "RELATIONSHIP_CHANGED",
    ].includes(error.code)
  );
}
export function ErrorNotice({ error }: { error: unknown }) {
  const cache = useQueryClient();
  const navigate = useNavigate();
  useEffect(() => {
    if (
      error instanceof ApiFailure &&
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
      {error instanceof ApiFailure ? error.message : "无法连接服务，请重试。"}
    </p>
  ) : null;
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
