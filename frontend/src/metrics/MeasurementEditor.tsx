import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api } from "../api";
import { Button, Input } from "../ui";
import { checked, ErrorNotice, isAccessFailure } from "../requests";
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
  const [multiple, setMultiple] = useState(false);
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
  if (multiple && !item)
    return (
      <CombinedMeasurements
        studentId={studentId}
        saved={saved}
        close={() => setMultiple(false)}
      />
    );
  return (
    <article>
      {!item && (
        <button
          className="quiet measure-jump"
          onClick={() => setMultiple(true)}
        >
          同时记录多项
        </button>
      )}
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
            className="secondary"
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
type MultiProps = Pick<
  Parameters<typeof MeasurementEditor>[0],
  "studentId" | "saved"
> & { close: () => void };
function CombinedMeasurements({ studentId, saved, close }: MultiProps) {
  const [time, setTime] = useState(() => localTime());
  const [fields, setFields] = useState<Partial<Record<Metric, string>>>({});
  const [done, setDone] = useState<Metric[]>([]);
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const attempts = useRef(new Map<Metric, { key: string; value: string }>());
  const keys = Object.keys(metrics) as Metric[];
  const pending = keys.filter((m) => fields[m] && !done.includes(m));
  return (
    <form
      className="combined"
      aria-label="同次测量"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(undefined);
        try {
          const measuredAt = new Date(time).toISOString();
          for (const metric of pending) {
            const value = fields[metric]!;
            const previous = attempts.current.get(metric);
            const key =
              previous?.value === value ? previous.key : crypto.randomUUID();
            attempts.current.set(metric, { key, value });
            try {
              checked(
                await api.POST("/api/v1/students/{studentId}/measurements", {
                  params: {
                    path: { studentId },
                    header: {
                      "X-FitNourish-Request": "web",
                      "Idempotency-Key": key,
                    },
                  },
                  body: { metric, measuredAt, value: Number(value) },
                }),
              );
              setDone((list) => [...list, metric]);
            } catch (reason) {
              setError(reason);
              if (isAccessFailure(reason)) break;
            }
          }
          await saved();
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2>同时记录多项</h2>
      <p className="hint">
        只填写本次测量的项目。共用同一个本地时间，逐项保存。
      </p>
      <fieldset disabled={busy}>
        <Input
          id="combined-time"
          label="测量时间"
          type="datetime-local"
          step="1"
          required
          value={time}
          disabled={done.length > 0}
          onChange={(e) => {
            setTime(e.target.value);
            attempts.current.clear();
          }}
        />
        <div className="measure-grid">
          {keys.map((m) => (
            <div key={m}>
              <Input
                id={"combined-" + m}
                label={metrics[m]}
                type="number"
                inputMode="decimal"
                step=".01"
                min="0"
                max="500"
                disabled={done.includes(m)}
                value={fields[m] ?? ""}
                onChange={(e) => setFields({ ...fields, [m]: e.target.value })}
              />
              {done.includes(m) && <small>✓ 已保存</small>}
            </div>
          ))}
        </div>
        <ErrorNotice error={error} />
        {done.length > 0 && (
          <p role="status">
            已保存 {done.length} 项
            {pending.length ? "，其余输入已保留。" : "。"}
          </p>
        )}
        {(!done.length || pending.length > 0) && (
          <Button disabled={!pending.length}>
            {busy
              ? "保存中…"
              : (error ? "重试 " : "保存 ") + pending.length + " 项"}
          </Button>
        )}
        <button
          type="button"
          className="secondary"
          onClick={() => {
            if (!pending.length || window.confirm("放弃未保存的输入并返回？"))
              close();
          }}
        >
          返回单项记录
        </button>
      </fieldset>
    </form>
  );
}
