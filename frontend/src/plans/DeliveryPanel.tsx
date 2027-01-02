import { RadioGroup } from "radix-ui";
import {
  Plus,
  RefreshCw,
  CalendarDays,
  Send,
  ArrowRight,
  Dumbbell,
  Utensils,
} from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Badge } from "../../preview/ui/badge";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "../../preview/ui/select";
import {
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "../../preview/ui/sheet";
import { Textarea } from "../../preview/ui/textarea";
import { ErrorNotice } from "../requests";
import { PlanBlockers, type PlanFix } from "./PlanBlockers";
import { NutritionSummary } from "./NutritionDetails";
import type { Draft, Preview, Version } from "./types";

type Props = {
  draft: Draft;
  studentName: string;
  preview?: Preview;
  error: unknown;
  updateExisting: boolean;
  onModeChange: (update: boolean) => void;
  replacement: string;
  onReplacementChange: (id: string) => void;
  versions: Version[];
  versionsError: unknown;
  loadingVersions: boolean;
  moreVersions: boolean;
  fetchingVersions: boolean;
  onMoreVersions: () => void;
  risks: string[];
  riskOpen: boolean;
  review: string;
  onReviewChange: (value: string) => void;
  dirty: boolean;
  stale: boolean;
  disabled: boolean;
  onFix: (target: PlanFix) => void;
  onPreview: () => Promise<void>;
  onDeliver: () => Promise<void>;
};

export function DeliveryPanel({
  draft,
  studentName,
  preview,
  error,
  updateExisting,
  onModeChange,
  replacement,
  onReplacementChange,
  versions,
  versionsError,
  loadingVersions,
  moreVersions,
  fetchingVersions,
  onMoreVersions,
  risks,
  riskOpen,
  review,
  onReviewChange,
  dirty,
  stale,
  disabled,
  onFix,
  onPreview,
  onDeliver,
}: Props) {
  const items =
    draft.kind === "training"
      ? (draft.content?.sessions ?? []).map((session) => ({
          day: session.day,
          title: session.title || "未命名训练",
          detail: `${session.exercises?.length ?? 0} 个动作`,
        }))
      : (draft.content?.days ?? []).map((day) => ({
          day: day.day,
          title: "营养安排",
          detail: `${day.meals?.length ?? 0} 餐`,
        }));
  const ready = Boolean(preview?.previewId && !dirty);
  const hasReplacement = !updateExisting || Boolean(replacement);
  const canPreview =
    !disabled &&
    !dirty &&
    hasReplacement &&
    Boolean(draft.startsOn && draft.endsOn);
  const previewReason = stale
    ? "草稿已有更新，请返回编辑区重新载入"
    : dirty
      ? "先保存草稿中的更改"
      : !draft.startsOn || !draft.endsOn
        ? "请设置计划日期"
        : !hasReplacement
          ? "请选择要更新的计划"
          : "";
  const changes = preview && !dirty ? preview.changes : null;
  return (
    <>
      <SheetHeader className="border-b px-6 py-5 pr-14">
        <SheetTitle>交付计划</SheetTitle>
        <SheetDescription>
          {studentName} ·{" "}
          {draft.kind === "training"
            ? `${items.length} 次训练`
            : `${items.length} 天营养安排`}
        </SheetDescription>
      </SheetHeader>
      <div className="draft-delivery-body">
        <ErrorNotice error={error} />
        <section
          id="delivery"
          className="delivery"
          aria-labelledby="delivery-mode-title"
        >
          <h2 id="delivery-mode-title">交付方式</h2>
          <RadioGroup.Root
            className="delivery-mode-options"
            value={updateExisting ? "update" : "new"}
            onValueChange={(value) => onModeChange(value === "update")}
            disabled={disabled}
            aria-labelledby="delivery-mode-title"
          >
            <label
              className="delivery-mode-option"
              data-selected={!updateExisting || undefined}
            >
              <RadioGroup.Item
                value="new"
                className="delivery-radio"
                aria-label="新增安排"
              >
                <RadioGroup.Indicator />
              </RadioGroup.Item>
              <Plus size={18} />
              <span>
                <strong>新增安排</strong>
                <small>把本计划加入学员日历</small>
              </span>
            </label>
            <label
              className="delivery-mode-option"
              data-selected={updateExisting || undefined}
            >
              <RadioGroup.Item
                id="replace-version"
                value="update"
                className="delivery-radio"
                aria-label="更新已有计划"
              >
                <RadioGroup.Indicator />
              </RadioGroup.Item>
              <RefreshCw size={18} />
              <span>
                <strong>更新已有计划</strong>
                <small>接替一份已交付的计划</small>
              </span>
            </label>
          </RadioGroup.Root>
          {updateExisting && (
            <div className="delivery-replacement">
              <label htmlFor="delivery-plan">要更新的计划</label>
              <Select
                value={replacement}
                onValueChange={onReplacementChange}
                disabled={disabled || loadingVersions}
              >
                <SelectTrigger
                  id="delivery-plan"
                  className="h-auto min-h-11 w-full text-left"
                >
                  <SelectValue
                    placeholder={
                      loadingVersions ? "正在载入计划…" : "选择已交付的计划"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {replacement &&
                    !versions.some((version) => version.id === replacement) && (
                      <SelectItem value={replacement}>
                        已选计划（名称未载入）
                      </SelectItem>
                    )}
                  {versions.map((version) => (
                    <SelectItem
                      key={version.id}
                      value={version.id}
                      textValue={version.name}
                    >
                      <span className="delivery-plan-option">
                        <strong>{version.name}</strong>
                        <small>
                          {version.effectiveFrom} — {version.effectiveTo}
                        </small>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <ErrorNotice error={versionsError} />
              {!loadingVersions &&
                !versions.length &&
                !moreVersions &&
                !versionsError && (
                  <p>
                    暂无可更新的{draft.kind === "training" ? "训练" : "营养"}
                    计划，可以选择新增安排。
                  </p>
                )}
              {moreVersions && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={fetchingVersions}
                  onClick={onMoreVersions}
                >
                  载入更多计划
                </Button>
              )}
              {replacement && (
                <p className="delivery-replacement-note">
                  从 {draft.startsOn || "计划开始日"}{" "}
                  起接替所选计划，原计划后续安排停止，之后也不会自动恢复。
                </p>
              )}
            </div>
          )}
          {(risks.length > 0 ||
            riskOpen ||
            preview?.conflicts.some(
              (item) => item.code === "RISK_REVIEW_REQUIRED",
            )) && (
            <div className="delivery-risk-field">
              {risks.length > 0 && <p>{risks.join("；")}</p>}
              <label htmlFor="plan-risk">本次计划的对应调整</label>
              <Textarea
                id="plan-risk"
                maxLength={1000}
                value={review}
                disabled={disabled}
                onChange={(e) => onReviewChange(e.target.value)}
                placeholder="填写计划中已作出的调整"
              />
            </div>
          )}
        </section>
        {preview && !dirty && (
          <PlanBlockers
            conflicts={preview.conflicts}
            kind={draft.kind}
            action="交付"
            onFix={onFix}
            disabled={disabled}
          />
        )}
        <section
          className="delivery-schedule"
          aria-labelledby="delivery-schedule-title"
        >
          <header>
            <h2 id="delivery-schedule-title">
              {changes ? "交付后的日历变更" : "将交付的安排"}
            </h2>
            <Badge variant="secondary">
              {changes ? `${changes.length} 项` : `${items.length} 项`}
            </Badge>
          </header>
          {changes ? (
            <ol>
              {changes.map((change, index) => (
                <li key={index}>
                  <CalendarDays size={17} />
                  <span>
                    <strong>
                      {change.description
                        .replace(/^截断原版本「([^」]+)」：/, "「$1」 ")
                        .replace(/；新版本结束后旧安排不会恢复。$/, "")}
                    </strong>
                    <small>{change.date}</small>
                  </span>
                  <Badge
                    variant={
                      change.action === "remove" ? "outline" : "secondary"
                    }
                  >
                    {change.action === "remove"
                      ? "停止原安排"
                      : change.action === "replace"
                        ? "更新"
                        : "新增"}
                  </Badge>
                </li>
              ))}
            </ol>
          ) : items.length ? (
            <ol>
              {items.map((item, index) => (
                <li key={index}>
                  {draft.kind === "training" ? (
                    <Dumbbell size={17} />
                  ) : (
                    <Utensils size={17} />
                  )}
                  <span>
                    <strong>{item.title}</strong>
                    <small>
                      {item.day || "未设日期"} · {item.detail}
                    </small>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="delivery-empty">
              {draft.kind === "training"
                ? "还没有训练安排，返回编辑区添加后再交付。"
                : "还没有营养安排，返回编辑区添加后再交付。"}
            </p>
          )}
        </section>
        {preview &&
          !dirty &&
          preview.nutritionSummary?.map((summary, index) => (
            <NutritionSummary key={index} summary={summary} />
          ))}
      </div>
      <footer className="delivery-fixed-footer">
        <span role="status">
          {previewReason || (ready ? "安排已预览" : "下一步查看日历变更")}
        </span>
        <div>
          {dirty && (
            <Button
              type="submit"
              form="draft-meta"
              variant="outline"
              disabled={disabled}
            >
              保存草稿
            </Button>
          )}
          {(!draft.startsOn || !draft.endsOn) && (
            <Button variant="outline" onClick={() => onFix("dates")}>
              设置日期
            </Button>
          )}
          {ready ? (
            <>
              <Button
                variant="ghost"
                disabled={disabled}
                onClick={() => void onPreview()}
              >
                刷新预览
              </Button>
              <Button disabled={disabled} onClick={() => void onDeliver()}>
                <Send />
                确认交付
              </Button>
            </>
          ) : (
            <Button
              disabled={!canPreview || !items.length}
              onClick={() => void onPreview()}
            >
              {disabled && !stale
                ? "处理中…"
                : changes
                  ? "重新预览"
                  : "查看交付预览"}
              <ArrowRight />
            </Button>
          )}
        </div>
      </footer>
    </>
  );
}
