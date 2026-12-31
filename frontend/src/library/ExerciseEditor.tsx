import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api } from "../api";
import { Button, Input } from "../ui";
import { checked, ErrorNotice, useRequestKey } from "../requests";
import { kinds, type Exercise } from "./types";
const schema = z.object({
  name: z.string().trim().min(1).max(200),
  bodyPart: z.string().trim().min(1).max(200),
  equipment: z.string().trim().min(1).max(200),
  measureKind: z.enum(["weighted_reps", "bodyweight_reps", "timed"]),
  instructions: z.string().trim().min(1).max(4000),
  isDemo: z.boolean(),
  enabled: z.boolean(),
});
export function ExerciseEditor({
  item,
  saved,
}: {
  item?: Exercise;
  saved: () => Promise<unknown>;
}) {
  const requestKey = useRequestKey();
  const [revision, setRevision] = useState(item?.revision);
  const [error, setError] = useState<unknown>();
  const [notice, setNotice] = useState("");
  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting, errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      name: item?.name ?? "",
      bodyPart: item?.bodyPart ?? "",
      equipment: item?.equipment ?? "",
      measureKind: item?.measureKind ?? "weighted_reps",
      instructions: item?.instructions ?? "",
      isDemo: item?.isDemo ?? false,
      enabled: item?.enabled ?? true,
    },
  });
  return (
    <article>
      <h2>{item ? "编辑动作" : "新增动作"}</h2>
      <ErrorNotice error={error} />
      {notice && <p role="status">{notice}</p>}
      {item && revision !== item.revision && (
        <p role="alert">服务器已有新版本，当前输入已保留。请核对后重新载入。</p>
      )}
      <form
        onSubmit={handleSubmit(async (values) => {
          setError(undefined);
          setNotice("");
          try {
            const { enabled, ...body } = values;
            if (item) {
              const result = checked(
                await api.PUT("/api/v1/admin/library/exercises/{exerciseId}", {
                  params: {
                    path: { exerciseId: item.id },
                    header: { "X-FitNourish-Request": "web" },
                  },
                  body: { ...body, enabled, revision: revision! },
                }),
              );
              setRevision(result.revision);
              reset({ ...result });
            } else {
              checked(
                await api.POST("/api/v1/admin/library/exercises", {
                  params: {
                    header: {
                      "X-FitNourish-Request": "web",
                      "Idempotency-Key": requestKey.keyFor(body),
                    },
                  },
                  body,
                }),
              );
              reset();
              requestKey.resetKey();
            }
            await saved();
            setNotice("条目已保存，历史版本已保留。");
          } catch (reason) {
            setError(reason);
          }
        })}
      >
        <fieldset disabled={isSubmitting} className="step-fields">
          <Input
            id="exercise-name"
            label="动作名称"
            required
            maxLength={200}
            {...register("name")}
          />
          <Input
            id="exercise-part"
            label="训练部位"
            required
            maxLength={200}
            {...register("bodyPart")}
          />
          <Input
            id="exercise-equipment"
            label="所需器械（无器械填徒手）"
            required
            maxLength={200}
            {...register("equipment")}
          />
          <label htmlFor="exercise-kind">计量类型</label>
          <select id="exercise-kind" {...register("measureKind")}>
            {Object.entries(kinds).map(([key, text]) => (
              <option key={key} value={key}>
                {text}
              </option>
            ))}
          </select>
          <label htmlFor="exercise-instructions">动作说明</label>
          <textarea
            id="exercise-instructions"
            required
            maxLength={4000}
            {...register("instructions")}
          />
          <label className="check">
            <input type="checkbox" {...register("isDemo")} />
            自编教学示例
          </label>
          {item && (
            <label className="check">
              <input type="checkbox" {...register("enabled")} />
              供新选择使用
            </label>
          )}
          {Object.values(errors).length > 0 && (
            <p role="alert">请填写完整的动作名称、部位、器械和说明。</p>
          )}
          <Button>{item ? "保存新版本" : "创建动作"}</Button>
        </fieldset>
      </form>
      {item && (
        <Button
          className="secondary"
          onClick={() => {
            reset(item);
            setRevision(item.revision);
            setError(undefined);
          }}
        >
          重新载入当前版本
        </Button>
      )}
    </article>
  );
}
