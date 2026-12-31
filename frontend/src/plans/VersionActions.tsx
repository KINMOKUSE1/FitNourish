import { useState } from "react";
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
}: {
  version: Version;
  reload: () => Promise<unknown>;
  denied: (error: unknown) => void;
}) {
  const navigate = useNavigate();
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
  return (
    <section aria-label="版本调整">
      <h2>调整计划</h2>
      <ErrorNotice error={error} />
      <form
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
          <legend>复制已交付内容</legend>
          <Input
            id="version-copy-name"
            label="新草稿名称"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            maxLength={200}
          />
          <Input
            id="version-copy-start"
            label="新草稿起始日期"
            type="date"
            min={businessToday()}
            value={startsOn}
            onChange={(event) => setStartsOn(event.target.value)}
            required
          />
          <p>
            日期整体平移，生成独立草稿。原版本和实绩保持不变；编辑后仍需预览和确认交付。
          </p>
          <Button className="secondary">复制为新草稿</Button>
        </fieldset>
      </form>
      {version.effectiveFrom &&
        version.effectiveTo &&
        version.effectiveTo >= businessToday() && (
          <>
            <h3>停止未来安排</h3>
            <Input
              id="version-stop"
              label="停止生效日期"
              type="date"
              min={businessToday()}
              max={version.effectiveTo}
              value={stopOn}
              onChange={(event) => {
                setStopOn(event.target.value);
                setPreview(undefined);
              }}
            />
            <Button
              disabled={
                busy ||
                !stopOn ||
                stopOn < businessToday() ||
                stopOn > version.effectiveTo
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
            {preview && (
              <section aria-label="停止安排预览">
                <h3>确认停止</h3>
                <p>
                  将停止 {preview.effectiveFrom} 至{" "}
                  {preview.expectedEffectiveTo}{" "}
                  的本版本安排。实绩和原版本保留，旧版本不会恢复。当天此类别已开始时最早次日起停止。
                </p>
                <Button
                  className="danger"
                  disabled={busy}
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
                <Button
                  className="secondary"
                  disabled={busy}
                  onClick={() => setPreview(undefined)}
                >
                  取消停止
                </Button>
              </section>
            )}
          </>
        )}
    </section>
  );
}
