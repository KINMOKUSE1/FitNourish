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
      AI_NOT_CONFIGURED:
        "真实模型凭据尚未配置，可以手工继续或显式选择演示样例。",
      AI_PREVIEW_EXPIRED: "这次AI预览已过期，原草稿保留，请重新预览。",
      AI_INPUT_CHANGED: "生成依据已有更新，原草稿保留，请重新预览后再生成。",
      AI_ALREADY_GENERATED: "这次预览已提交，请刷新建议状态，避免重复生成。",
      AI_REVIEW_REQUIRED: "请先审核日期、计量、资源与限制，再明确采纳。",
      AI_CONTENT_CONFLICT:
        "建议仍有未解决的冲突，原草稿保留，请核对后重新生成。",
      AI_RESULT_NOT_READY: "这条建议当前不能执行该操作，请刷新建议状态。",
      RESOURCE_NOT_FOUND: "内容不存在或已无权访问。",
      RELATIONSHIP_CHANGED: "指导关系已经变化，请从学员名单重新进入。",
      RELATIONSHIP_ENDED:
        "指导关系已结束，不能新建会话或继续发送；已有私聊可回看。",
      INVALID_READ_POSITION: "消息已有变化，请刷新后重试标记已读。",
      MALFORMED_REQUEST: "请检查标出的字段，其他输入已保留。",
      ROLE_FORBIDDEN: "当前账号无权访问这些内容。",
      KEY_REUSED: "这次请求的内容已变化，请核对后重新提交。",
      GOAL_CHANGED: "目标已有新阶段。输入已保留，请重新载入当前目标后核对。",
      GOAL_START_CONFLICT: "新阶段不能早于当前阶段的开始日期。",
      GOAL_STAGE_REQUIRED: "请到身体测量与阶段目标页面调整目标，保留历史阶段。",
      IMMUTABLE_METRIC: "不能改变测量指标，请新增一条测量。",
      LIBRARY_DUPLICATE: "已有同名、同生熟状态的食物，请编辑现有条目。",
      LIBRARY_NAME_TOO_LONG: "名称标准化后过长，请缩短名称。",
      PREVIEW_STALE: "预览已失效。草稿仍保留，请重新载入核对后再次预览。",
      CATEGORY_STARTED: "该类别今天已有执行记录，最早从次日起变更。",
      PLAN_WINDOW_CHANGED: "版本生效范围已有变化，请刷新并重新预览。",
      INVALID_WITHDRAW_DATE: "停止日期须为今天或之后，且在当前生效范围内。",
      REPLACEMENT_UNAVAILABLE: "原版本已变化或不能替换，请刷新后重新选择。",
      DRAFT_DELIVERED: "这份草稿已经交付，请重新载入并查看已交付版本。",
      RESOURCE_ARCHIVED: "这份内容已丢弃，请返回列表创建新内容。",
      IMAGE_TOO_LARGE: "照片不能超过 10 MiB，请选择较小的文件。",
      INVALID_IMAGE:
        "请选择有效的静态 JPEG、PNG 或 WebP，且不超过 2400 万像素。",
      FUTURE_PHOTO_DATE: "拍摄日期不能晚于北京时间今天。",
      PHOTO_ALREADY_EXISTS: "这一天此角度已有照片，请先删除原照片后再上传。",
      FILE_STORAGE_UNAVAILABLE: "照片文件暂时不可用，请稍后重试。",
      WORKOUT_ALREADY_EXISTS: "这次安排已有训练记录，请刷新日历后打开或续练。",
      WORKOUT_UNAVAILABLE: "安排已停止生效或尚未到训练日期，请刷新日历。",
      FUTURE_WORKOUT_DATE: "实际训练日期不能晚于北京时间今天。",
      INVALID_WORKOUT_STATUS:
        "结束状态与已保存组数不符，请先保存实际值后核对。",
      EMPTY_WORKOUT: "请至少添加一个动作。",
      FUTURE_MEAL_DATE: "实际饮食日期不能晚于北京时间今天。",
      INVALID_MEAL_STATUS: "请选择实际食物，或将计划餐次明确标记为未进食。",
      IMMUTABLE_MEAL_SOURCE: "不能改变已有记录所属的计划餐次，请刷新后核对。",
      INVALID_MEAL_DAY: "计划餐次的记录日期需与安排日期一致。",
      MEAL_ALREADY_EXISTS: "这餐已有记录，请刷新后修改已有记录。",
      MEAL_UNAVAILABLE: "餐次已停止生效或尚未到日期，请刷新后核对。",
      DAY_INCOMPLETE: "仍有计划餐次尚未记录，请逐餐核对。",
      DAY_CHANGED: "当日记录已有变化，请核对最新记录后再次确认。",
      RESOURCE_CHANGED:
        "条目已更新或停用，请重新选择；已有计划和实际记录仍可保留。",
      NUTRITION_DAY_EXISTS: "目标日期已有营养安排，请选择其他日期。",
      PLAN_CONFLICT: "日期与已有同类计划冲突，请重新预览。",
      DRAFT_TOO_LARGE: "安排数量已达到上限，请缩小本次计划范围。",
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
