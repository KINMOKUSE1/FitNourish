import { useRef, useState } from "react";
import { Save } from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Input } from "../../preview/ui/input";
import { Root as Label } from "@radix-ui/react-label";
import { useEditorExit } from "./useEditorExit";
import { Textarea } from "../../preview/ui/textarea";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "../../preview/ui/select";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "../../preview/ui/sheet";
import { ErrorNotice, useRequestKey, ApiFailure } from "../requests";
import {
  localTime,
  type Measurement,
  type Goal,
  type Metric,
} from "../metrics/fields";
import { saveMeasurement, saveGoal } from "../metrics/mutations";
import { businessToday } from "../business-time";
export const mobileMetrics: Record<
  Metric,
  { label: string; unit: string; min: number; max: number }
> = {
  weight_kg: { label: "体重", unit: "kg", min: 0.01, max: 500 },
  body_fat_percent: { label: "体脂率", unit: "%", min: 0, max: 100 },
  waist_cm: { label: "腰围", unit: "cm", min: 0.01, max: 300 },
  hip_cm: { label: "臀围", unit: "cm", min: 0.01, max: 300 },
  chest_cm: { label: "胸围", unit: "cm", min: 0.01, max: 300 },
};
function defaultTime() {
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Shanghai",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date());
  return localTime(`${businessToday()}T${time}:00+08:00`);
}
export function StudentMeasurementSheet({
  studentId,
  metric: initial,
  item,
  close,
  saved,
  reload,
}: {
  studentId: string;
  metric: Metric;
  item?: Measurement;
  close: () => void;
  saved: (value: Measurement) => Promise<void>;
  reload: () => Promise<Measurement | undefined>;
}) {
  const [metric, setMetric] = useState(item?.metric ?? initial),
    [value, setValue] = useState(item?.value.toString() ?? ""),
    [time, setTime] = useState(
      item ? localTime(item.measuredAt) : defaultTime(),
    ),
    [revision, setRevision] = useState(item?.revision);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>(),
    [validation, setValidation] = useState("");
  const lock = useRef(false),
    key = useRequestKey(),
    field = mobileMetrics[metric];
  const initialFields = useRef({ value, time, metric });
  const exit = useEditorExit(
    value !== initialFields.current.value ||
      time !== initialFields.current.time ||
      metric !== initialFields.current.metric,
    busy,
    close,
  );
  return (
    <Sheet open onOpenChange={exit.onOpenChange}>
      <SheetContent
        side="bottom"
        className="student-sheet max-h-[90dvh] gap-0 rounded-t-3xl"
      >
        <SheetHeader>
          <SheetTitle>{item ? "更正测量" : "记录一次体测"}</SheetTitle>
          <SheetDescription>
            {item ? "修改这条记录的数值或时间" : "按自己的节奏，留下今天的变化"}
          </SheetDescription>
        </SheetHeader>
        <form
          className="student-editor-form"
          onSubmit={async (event) => {
            event.preventDefault();
            if (lock.current) return;
            setValidation("");
            const number = Number(value),
              date = new Date(time);
            if (
              !value.trim() ||
              !Number.isFinite(number) ||
              number < field.min ||
              number > field.max
            ) {
              setValidation(
                `请填写${field.min}—${field.max}${field.unit}之间的数值`,
              );
              return;
            }
            if (
              !time ||
              !Number.isFinite(date.getTime()) ||
              date.getTime() > Date.now()
            ) {
              setValidation("请选择已经发生的测量时间");
              return;
            }
            lock.current = true;
            setBusy(true);
            setError(undefined);
            try {
              const body = {
                metric,
                value: number,
                measuredAt: date.toISOString(),
              };
              const result = await saveMeasurement(
                studentId,
                body,
                key.keyFor(body),
                item ? { id: item.id, revision: revision! } : undefined,
              );
              await saved(result);
            } catch (reason) {
              setError(reason);
            } finally {
              lock.current = false;
              setBusy(false);
            }
          }}
        >
          <div className="student-editor-body">
            <fieldset disabled={busy}>
              <Label htmlFor="student-measurement-metric">测量指标</Label>
              <Select
                value={metric}
                disabled={!!item}
                onValueChange={(v) => setMetric(v as Metric)}
              >
                <SelectTrigger
                  id="student-measurement-metric"
                  className="w-full h-11 bg-white text-base"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(mobileMetrics).map(([id, m]) => (
                    <SelectItem key={id} value={id}>
                      {m.label} · {m.unit}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="student-measurement-value">
                <Input
                  className="h-20 text-4xl md:text-4xl"
                  aria-label={`${field.label}数值`}
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min={field.min}
                  max={field.max}
                  required
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                />
                <span>{field.unit}</span>
              </div>
              <Label htmlFor="student-measurement-time">测量时间</Label>
              <Input
                id="student-measurement-time"
                className="h-11 text-base md:text-base"
                type="datetime-local"
                max={localTime()}
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
              <p className="student-input-hint">时间按当前设备时区显示</p>
            </fieldset>
            <ErrorNotice error={error} />
            {validation && <p role="alert">{validation}</p>}
            {error instanceof ApiFailure &&
              error.code === "REVISION_CONFLICT" && (
                <Button
                  variant="outline"
                  type="button"
                  onClick={async () => {
                    const latest = await reload();
                    if (latest) {
                      setRevision(latest.revision);
                      setValue(String(latest.value));
                      setTime(localTime(latest.measuredAt));
                      setError(undefined);
                    }
                  }}
                >
                  载入最新记录
                </Button>
              )}
          </div>
          <div className="student-sheet-action">
            <Button
              className="student-primary w-full"
              disabled={busy || !value.trim()}
            >
              {busy ? "正在保存…" : item ? "保存更正" : "保存测量"}
              <Save size={18} />
            </Button>
          </div>
        </form>
      </SheetContent>
      {exit.confirmation}
    </Sheet>
  );
}
export function StudentGoalSheet({
  studentId,
  current,
  close,
  saved,
  reload,
}: {
  studentId: string;
  current: Goal | null;
  close: () => void;
  saved: (goal: Goal) => Promise<void>;
  reload: () => Promise<Goal | null | undefined>;
}) {
  const [title, setTitle] = useState(current?.primaryGoal ?? ""),
    [target, setTarget] = useState(current?.targetWeightKg?.toString() ?? ""),
    [start, setStart] = useState(businessToday()),
    [deadline, setDeadline] = useState(current?.deadline ?? ""),
    [other, setOther] = useState(current?.otherGoals ?? "");
  const [expected, setExpected] = useState(current?.id ?? null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>(),
    [validation, setValidation] = useState("");
  const lock = useRef(false),
    key = useRequestKey();
  const initialFields = useRef(
    JSON.stringify({ title, target, start, deadline, other }),
  );
  const exit = useEditorExit(
    initialFields.current !==
      JSON.stringify({ title, target, start, deadline, other }),
    busy,
    close,
  );
  return (
    <Sheet open onOpenChange={exit.onOpenChange}>
      <SheetContent
        side="bottom"
        className="student-sheet max-h-[92dvh] gap-0 rounded-t-3xl"
      >
        <SheetHeader>
          <SheetTitle>
            {current ? "下一阶段的目标" : "定一个阶段目标"}
          </SheetTitle>
          <SheetDescription>
            {current
              ? "保存新阶段，原来的目标记录会保留"
              : "不一定是体重，也可以是训练表现或习惯"}
          </SheetDescription>
        </SheetHeader>
        <form
          className="student-editor-form"
          onSubmit={async (event) => {
            event.preventDefault();
            if (lock.current) return;
            setValidation("");
            if (!title.trim()) {
              setValidation("写下这一阶段想做到的事");
              return;
            }
            if (
              start > businessToday() ||
              (current && start < current.startsOn) ||
              (deadline && deadline < start)
            ) {
              setValidation(
                "开始日期不能早于当前阶段或晚于今天，截止日期应在开始日之后",
              );
              return;
            }
            const weight = target.trim() ? Number(target) : null;
            if (
              weight != null &&
              (!Number.isFinite(weight) || weight <= 0 || weight > 500)
            ) {
              setValidation("目标体重请填0—500kg之间的正数，或留空");
              return;
            }
            lock.current = true;
            setBusy(true);
            setError(undefined);
            try {
              const body = {
                primaryGoal: title.trim(),
                targetWeightKg: weight,
                startsOn: start,
                deadline: deadline || null,
                otherGoals: other.trim() || null,
                expectedCurrentId: expected,
              };
              const result = await saveGoal(studentId, body, key.keyFor(body));
              await saved(result);
            } catch (reason) {
              setError(reason);
            } finally {
              lock.current = false;
              setBusy(false);
            }
          }}
        >
          <div className="student-editor-body">
            <fieldset disabled={busy}>
              <Label htmlFor="student-goal-title">这一阶段想做到什么</Label>
              <Textarea
                id="student-goal-title"
                className="min-h-24 text-base md:text-base"
                maxLength={200}
                required
                placeholder="例如：每周稳定练三次，提升攀岩时的核心稳定性"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <Label htmlFor="student-goal-weight">
                目标体重 · kg <span>选填</span>
              </Label>
              <Input
                id="student-goal-weight"
                className="h-11 text-base md:text-base"
                type="number"
                inputMode="decimal"
                min="0.01"
                max="500"
                step="0.01"
                placeholder="也可以不设体重目标"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              />
              <div className="student-editor-dates">
                <div>
                  <Label htmlFor="student-goal-start">开始日期</Label>
                  <Input
                    id="student-goal-start"
                    className="h-11 text-base md:text-base"
                    type="date"
                    required
                    min={current?.startsOn}
                    max={businessToday()}
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="student-goal-deadline">截止日期 · 选填</Label>
                  <Input
                    id="student-goal-deadline"
                    className="h-11 text-base md:text-base"
                    type="date"
                    min={start}
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                  />
                </div>
              </div>
              <Label htmlFor="student-goal-other">
                还想记录的事 <span>选填</span>
              </Label>
              <Textarea
                id="student-goal-other"
                className="min-h-20 text-base md:text-base"
                maxLength={1000}
                value={other}
                onChange={(e) => setOther(e.target.value)}
              />
            </fieldset>
            <ErrorNotice error={error} />
            {validation && <p role="alert">{validation}</p>}
            {error instanceof ApiFailure && error.code === "GOAL_CHANGED" && (
              <Button
                type="button"
                variant="outline"
                onClick={async () => {
                  const latest = await reload();
                  if (latest !== undefined) {
                    setExpected(latest?.id ?? null);
                    if (latest && start < latest.startsOn)
                      setStart(latest.startsOn);
                    setError(undefined);
                  }
                }}
              >
                载入当前阶段
              </Button>
            )}
          </div>
          <div className="student-sheet-action">
            <Button
              className="student-primary w-full"
              disabled={busy || !title.trim()}
            >
              {busy ? "正在保存…" : current ? "保存新阶段" : "开始这一阶段"}
              <Save size={18} />
            </Button>
          </div>
        </form>
      </SheetContent>
      {exit.confirmation}
    </Sheet>
  );
}
