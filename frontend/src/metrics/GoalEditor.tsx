import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api } from "../api";
import { Button, Input } from "../ui";
import { checked, ErrorNotice } from "../requests";
import { businessDate, type Goal } from "./fields";
const schema = z.object({
  primaryGoal: z.string().trim().min(1).max(200),
  targetWeightKg: z.string(),
  startsOn: z.string().min(1),
  deadline: z.string(),
  otherGoals: z.string().max(1000),
});
const defaults = (current: Goal | null) => ({
  primaryGoal: current?.primaryGoal ?? "",
  targetWeightKg: current?.targetWeightKg?.toString() ?? "",
  startsOn: businessDate(),
  deadline: current?.deadline ?? "",
  otherGoals: current?.otherGoals ?? "",
});
export function GoalEditor({
  studentId,
  current,
  saved,
}: {
  studentId: string;
  current: Goal | null;
  saved: () => Promise<unknown>;
}) {
  const [expected, setExpected] = useState(current?.id ?? null);
  const [error, setError] = useState<unknown>();
  const [notice, setNotice] = useState("");
  const attempt = useRef({ signature: "", key: "" });
  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting, errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: defaults(current),
  });
  return (
    <article>
      <h2>{current ? "调整阶段目标" : "设定阶段目标"}</h2>
      <p>
        调整会保留旧阶段。起始体重取阶段开始日及之前最近的测量并冻结；目标体重与截止日可以留空。日期按北京时间计算。
      </p>
      <ErrorNotice error={error} />
      {notice && <p role="status">{notice}</p>}
      {expected !== (current?.id ?? null) && (
        <p role="alert">目标已有新阶段，当前输入已保留，请核对后重新载入。</p>
      )}
      <form
        onSubmit={(event) => {
          void handleSubmit(async (values) => {
            setError(undefined);
            setNotice("");
            try {
              const body = {
                ...values,
                targetWeightKg: values.targetWeightKg.trim()
                  ? Number(values.targetWeightKg)
                  : null,
                deadline: values.deadline || null,
                otherGoals: values.otherGoals || null,
                expectedCurrentId: expected,
              };
              const signature = JSON.stringify(body);
              if (attempt.current.signature !== signature)
                attempt.current = { signature, key: crypto.randomUUID() };
              const goal = checked(
                await api.POST("/api/v1/students/{studentId}/goals", {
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
              setExpected(goal.id);
              await saved();
              reset(defaults(goal));
              setNotice("目标阶段已保存，历史阶段已保留。");
            } catch (reason) {
              setError(reason);
            }
          })(event);
        }}
      >
        <fieldset disabled={isSubmitting} className="step-fields">
          <Input
            id="goal-primary"
            label="主要目标"
            required
            maxLength={200}
            {...register("primaryGoal")}
          />
          <Input
            id="goal-target"
            label="目标体重（kg，可选）"
            type="number"
            min="0.01"
            max="500"
            step="0.01"
            {...register("targetWeightKg")}
          />
          <Input
            id="goal-start"
            label="阶段开始日期"
            type="date"
            required
            {...register("startsOn")}
          />
          <Input
            id="goal-deadline"
            label="目标截止日期（可选）"
            type="date"
            {...register("deadline")}
          />
          <label htmlFor="goal-other">其他目标（可选）</label>
          <textarea
            id="goal-other"
            maxLength={1000}
            {...register("otherGoals")}
          />
          {Object.values(errors).length > 0 && (
            <p role="alert">请填写主要目标和有效的开始日期。</p>
          )}
          <Button>{current ? "保存新阶段" : "开始目标阶段"}</Button>
        </fieldset>
      </form>
      <Button
        className="secondary"
        onClick={() => {
          reset(defaults(current));
          setExpected(current?.id ?? null);
          setError(undefined);
        }}
      >
        重新载入当前目标
      </Button>
    </article>
  );
}
