import { useId, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../preview/ui/select";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { api } from "../api";
import {
  ApiFailure,
  checked,
  ErrorNotice,
  isAccessFailure,
  useRequestKey,
} from "../requests";
import { Button, Input } from "../ui";
import { addDays, businessToday, type Version } from "./types";
import type { components } from "../api.generated";

export function VersionActions({
  version,
  reload,
  denied,
  compact = false,
}: {
  version: Version;
  reload: () => Promise<unknown>;
  denied: (error: unknown) => void;
  compact?: boolean;
}) {
  const navigate = useNavigate();
  const id = useId();
  const [operation, setOperation] = useState<"copy" | "stop">("copy");
  const cache = useQueryClient();
  const copyKey = useRequestKey();
  const withdrawKey = useRequestKey();
  const [name, setName] = useState(`${version.name.slice(0, 190)}（副本）`);
  const [startsOn, setStartsOn] = useState(addDays(businessToday(), 1));
  const [stopOn, setStopOn] = useState(
    version.effectiveFrom && version.effectiveFrom > businessToday()
      ? version.effectiveFrom
      : addDays(businessToday(), 1),
  );
  const [preview, setPreview] =
    useState<components["schemas"]["WithdrawInput"]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const fail = (reason: unknown) => {
    setError(reason);
    if (isAccessFailure(reason)) denied(reason);
  };
  const canWithdraw =
    !!version.effectiveFrom &&
    !!version.effectiveTo &&
    version.effectiveTo >= businessToday();
  const copyFields = (
    <>
      <Input
        id={compact ? id + "-copy-name" : "version-copy-name"}
        label="新草稿名称"
        value={name}
        onChange={(event) => setName(event.target.value)}
        required
        maxLength={200}
      />
      <Input
        id={compact ? id + "-copy-start" : "version-copy-start"}
        label="新草稿起始日期"
        type="date"
        min={businessToday()}
        value={startsOn}
        onChange={(event) => setStartsOn(event.target.value)}
        required
      />
    </>
  );
  return (
    <section
      aria-label="版本调整"
      className={compact ? "version-action-compact" : undefined}
    >
      {!compact && <h2>调整计划</h2>}
      {compact && canWithdraw && (
        <div className="version-action-picker">
          <label id={id + "-operation-label"}>操作</label>
          <Select
            value={operation}
            disabled={busy}
            onValueChange={(value) => {
              setOperation(value as "copy" | "stop");
              setPreview(undefined);
              setError(undefined);
            }}
          >
            <SelectTrigger
              aria-labelledby={id + "-operation-label"}
              className="w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="copy">复制为新草稿</SelectItem>
              <SelectItem value="stop">停止未来安排</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}
      <ErrorNotice error={error} />
      {(!compact || operation === "copy" || !canWithdraw) && (
        <form
          className={compact ? "version-action-copy" : undefined}
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            setError(undefined);
            try {
              const body = { name, startsOn };
              const result = checked(
                await api.POST("/api/v1/plan-versions/{versionId}/copy", {
                  params: {
                    path: { versionId: version.id },
                    header: {
                      "X-FitNourish-Request": "web",
                      "Idempotency-Key": copyKey.keyFor(body),
                    },
                  },
                  body,
                }),
              );
              navigate(
                `/coach/drafts/${result.id}?replaceVersionId=${version.id}`,
              );
            } catch (reason) {
              fail(reason);
            } finally {
              setBusy(false);
            }
          }}
        >
          <fieldset disabled={busy}>
            {!compact && <legend>复制已交付内容</legend>}
            {compact ? (
              <div className="version-action-fields">{copyFields}</div>
            ) : (
              copyFields
            )}
            {!compact && (
              <p>
                日期整体平移，生成独立草稿。原版本和实绩保持不变；编辑后仍需预览和确认交付。
              </p>
            )}
            {compact ? (
              <footer className="version-action-footer">
                <Button type="submit" variant="default">
                  复制为新草稿
                </Button>
              </footer>
            ) : (
              <Button>复制为新草稿</Button>
            )}
          </fieldset>
        </form>
      )}
      {canWithdraw && (!compact || operation === "stop") && (
        <div className={compact ? "version-action-stop" : undefined}>
          {!compact && <h3>停止未来安排</h3>}
          <Input
            id={compact ? id + "-stop" : "version-stop"}
            label="停止生效日期"
            type="date"
            min={businessToday()}
            max={version.effectiveTo ?? undefined}
            disabled={compact && busy}
            value={stopOn}
            onChange={(event) => {
              setStopOn(event.target.value);
              setPreview(undefined);
            }}
          />
          {(!compact || !preview) && (
            <div className={compact ? "version-action-footer" : undefined}>
              <Button
                disabled={
                  busy ||
                  !stopOn ||
                  stopOn < businessToday() ||
                  stopOn > version.effectiveTo!
                }
                onClick={() => {
                  setError(undefined);
                  setPreview({
                    effectiveFrom: stopOn,
                    expectedEffectiveFrom: version.effectiveFrom!,
                    expectedEffectiveTo: version.effectiveTo!,
                    confirm: true,
                  });
                }}
              >
                预览停止后续安排
              </Button>
            </div>
          )}
          {preview && (
            <section
              aria-label="停止安排预览"
              className={compact ? "version-action-preview" : undefined}
            >
              <h3>确认停止</h3>
              {compact ? (
                <>
                  <strong>
                    {preview.effectiveFrom} — {preview.expectedEffectiveTo}
                  </strong>
                  <p>
                    此范围的安排将停止。已记录实绩与原版本保留，旧版本不会恢复。
                  </p>
                  <small>当天已有此类记录时，最早从次日停止。</small>
                </>
              ) : (
                <p>
                  将停止 {preview.effectiveFrom} 至{" "}
                  {preview.expectedEffectiveTo}{" "}
                  的本版本安排。实绩和原版本保留，旧版本不会恢复。当天此类别已开始时最早次日起停止。
                </p>
              )}
              <div className={compact ? "version-action-footer" : undefined}>
                {compact && (
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={() => setPreview(undefined)}
                  >
                    取消停止
                  </Button>
                )}
                <Button
                  disabled={busy}
                  variant={compact ? "destructive" : undefined}
                  onClick={async () => {
                    setBusy(true);
                    setError(undefined);
                    try {
                      checked(
                        await api.POST(
                          "/api/v1/plan-versions/{versionId}/withdraw",
                          {
                            params: {
                              path: { versionId: version.id },
                              header: {
                                "X-FitNourish-Request": "web",
                                "Idempotency-Key": withdrawKey.keyFor(preview),
                              },
                            },
                            body: preview,
                          },
                        ),
                      );
                      setPreview(undefined);
                      await reload();
                      await cache.invalidateQueries({ queryKey: ["calendar"] });
                      await cache.invalidateQueries({
                        queryKey: ["plan-versions"],
                      });
                    } catch (reason) {
                      fail(reason);
                      if (reason instanceof ApiFailure) {
                        setPreview(undefined);
                        await reload();
                      }
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  确认停止后续安排
                </Button>
                {!compact && (
                  <Button disabled={busy} onClick={() => setPreview(undefined)}>
                    取消停止
                  </Button>
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </section>
  );
}
