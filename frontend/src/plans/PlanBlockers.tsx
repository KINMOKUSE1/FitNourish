import { useId } from "react";
import { CalendarClock, Layers, CircleAlert, ArrowRight } from "lucide-react";
import { Button } from "../../preview/ui/button";
import type { ApiError } from "../api";
import { addDays, businessToday } from "./types";
export type PlanFix = "dates" | "replacement" | "profile" | "risk";
export function PlanBlockers({
  conflicts,
  kind,
  action,
  onFix,
  onRestart,
  disabled = false,
}: {
  conflicts: ApiError[];
  kind: "training" | "nutrition";
  action: "采纳" | "交付";
  onFix?: (target: PlanFix) => void;
  onRestart?: () => void;
  disabled?: boolean;
}) {
  const id = useId();
  const items = conflicts.filter(
    (item, index, all) =>
      all.findIndex(
        (other) => other.code === item.code && other.message === item.message,
      ) === index,
  );
  if (!items.length) return null;
  const label = kind === "training" ? "训练" : "营养";
  const tomorrow = addDays(businessToday(), 1);
  return (
    <section className="plan-blockers" aria-labelledby={id} role="alert">
      <header>
        <CircleAlert size={17} aria-hidden="true" />
        <h3 id={id}>
          暂不能{action} · {items.length} 项待处理
        </h3>
      </header>
      <ul>
        {items.map((item, index) => {
          let title = item.message;
          let detail = item.fields
            ? Object.values(item.fields).flat().join("、")
            : "";
          let target: PlanFix | undefined;
          let button = "";
          let restart = false;
          if (item.code === "CATEGORY_STARTED") {
            title = "今天已有" + label + "记录";
            detail =
              "新计划最早从 " +
              tomorrow +
              " 开始，计划内的训练或餐次日期也要一起调整。";
            target = "dates";
            button = "修改计划日期";
          } else if (item.code === "PLAN_OVERLAP") {
            title = "所选日期已有" + label + "计划";
            detail =
              "接替现有安排时，选择“更新已有计划”；另加安排则调整到空闲日期。";
            target = "replacement";
            button = "选择已有计划";
          } else if (
            ["INVALID_PLAN_DATES", "PLAN_DATES_REQUIRED"].includes(item.code)
          ) {
            title = "计划日期需要调整";
            detail = item.message;
            target = "dates";
            button = "修改计划日期";
          } else if (item.code === "REPLACEMENT_UNAVAILABLE") {
            title = "所选计划暂时无法更新";
            detail = "查看计划的生效日期，重新选择要接替的计划。";
            target = "replacement";
            button = "重新选择计划";
          } else if (
            ["PROFILE_INCOMPLETE", "PROFILE_UNCONFIRMED"].includes(item.code)
          ) {
            title = "学员资料待补充";
            detail = item.fields
              ? Object.values(item.fields).flat().join("、")
              : item.message;
            target = "profile";
            button = "查看学员资料";
          } else if (item.code === "RISK_REVIEW_REQUIRED") {
            title = "需要填写本次调整说明";
            detail = "学员有已知限制或过敏，请说明计划中的对应调整。";
            target = "risk";
            button = "填写调整说明";
          } else if (
            [
              "AI_PREVIEW_EXPIRED",
              "AI_INPUT_CHANGED",
              "REVISION_CONFLICT",
            ].includes(item.code)
          ) {
            title = "建议依据已更新";
            detail = "使用当前草稿重新预览并生成建议。";
            restart = true;
            button = "重新起草";
          }
          const Icon =
            target === "dates"
              ? CalendarClock
              : target === "replacement"
                ? Layers
                : CircleAlert;
          return (
            <li key={item.code + index}>
              <Icon size={16} aria-hidden="true" />
              <div>
                <strong>{title}</strong>
                {detail && <p>{detail}</p>}
              </div>
              {target && onFix ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={disabled}
                  onClick={() => {
                    if (target) onFix?.(target);
                  }}
                >
                  {button}
                  <ArrowRight aria-hidden="true" />
                </Button>
              ) : restart && onRestart ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={disabled}
                  onClick={onRestart}
                >
                  {button}
                  <ArrowRight aria-hidden="true" />
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
      {action === "采纳" && (
        <div className="plan-blocker-next">
          调整后重新预览、生成建议。
          {onRestart && (
            <Button
              type="button"
              variant="link"
              size="sm"
              disabled={disabled}
              onClick={onRestart}
            >
              返回起草设置
              <ArrowRight aria-hidden="true" />
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
