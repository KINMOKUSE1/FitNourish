import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api } from "../api";
import { Button, Input } from "../ui";
import { checked, ErrorNotice } from "../requests";
import { localTime, metrics, type Measurement, type Metric } from "./fields";
const schema = z.object({
  metric: z.enum([
    "weight_kg",
    "body_fat_percent",
    "waist_cm",
    "hip_cm",
    "chest_cm",
  ]),
  value: z.number().min(0).max(500),
  measuredAt: z.string().min(1),
});
export function MeasurementEditor({
  studentId,
  item,
  metric,
  saved,
  cancel,
  reload,
}: {
  studentId: string;
  item?: Measurement;
  metric: Metric;
  saved: () => Promise<unknown>;
  cancel: () => void;
  reload: () => Promise<Measurement | undefined>;
}) {
  const [error, setError] = useState<unknown>();
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(item?.revision);
  const attempt = useRef({ signature: "", key: "" });
  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting, errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      metric: item?.metric ?? metric,
      value: item?.value ?? NaN,
      measuredAt: localTime(item?.measuredAt),
    },
  });
  return (
    <article>
      <h2>{item ? "更正测量" : "记录测量"}</h2>
      <p>
        时间按设备本地时区填写。补录按测量时间归位，更正保留同一记录并校验版本。
      </p>
      <ErrorNotice error={error} />
      {notice && <p role="status">{notice}</p>}
      <form
        onSubmit={(event) => {
          void handleSubmit(async (values) => {
            setError(undefined);
            setNotice("");
            try {
              const body = {
                ...values,
                measuredAt: new Date(values.measuredAt).toISOString(),
              };
              if (item) {
                const updated = checked(
                  await api.PATCH("/api/v1/measurements/{measurementId}", {
                    params: {
                      path: { measurementId: item.id },
                      header: { "X-FitNourish-Request": "web" },
                    },
                    body: { ...body, revision: revision! },
                  }),
                );
                setRevision(updated.revision);
                reset({
                  metric: updated.metric,
                  value: updated.value,
                  measuredAt: localTime(updated.measuredAt),
                });
              } else {
                const signature = JSON.stringify(body);
                if (attempt.current.signature !== signature)
                  attempt.current = { signature, key: crypto.randomUUID() };
                checked(
                  await api.POST("/api/v1/students/{studentId}/measurements", {
                    params: {
                      path: { studentId },
                      header: {
                        "X-FitNourish-Request": "web",
                        "Idempotency-Key": attempt.current.key,
                      },
                    },
                    body,
                  }),
                );
              }
              await saved();
              setNotice("测量已保存。");
              if (!item) {
                reset({
                  metric: values.metric,
                  value: NaN,
                  measuredAt: localTime(),
                });
                attempt.current = { signature: "", key: "" };
              }
            } catch (reason) {
              setError(reason);
            }
          })(event);
        }}
      >
        <fieldset disabled={isSubmitting} className="step-fields">
          <label htmlFor="measurement-metric">测量指标</label>
          <select
            id="measurement-metric"
            disabled={Boolean(item)}
            {...register("metric")}
          >
            {Object.entries(metrics).map(([key, text]) => (
              <option key={key} value={key}>
                {text}
              </option>
            ))}
          </select>
          <Input
            id="measurement-value"
            label="测量数值"
            type="number"
            step="0.01"
            required
            {...register("value", { valueAsNumber: true })}
          />
          <Input
            id="measurement-time"
            label="测量时间"
            type="datetime-local"
            step="1"
            required
            {...register("measuredAt")}
          />
          {Object.values(errors).length > 0 && (
            <p role="alert">请填写有效的测量数值和时间。</p>
          )}
          <Button>{item ? "保存更正" : "保存测量"}</Button>
        </fieldset>
      </form>
      {item && (
        <>
          <Button
            onClick={async () => {
              const latest = await reload();
              if (latest) {
                setRevision(latest.revision);
                reset({
                  metric: latest.metric,
                  value: latest.value,
                  measuredAt: localTime(latest.measuredAt),
                });
                setError(undefined);
                setNotice("");
              }
            }}
          >
            重新载入测量版本
          </Button>
          <Button onClick={cancel}>结束更正</Button>
        </>
      )}
    </article>
  );
}
