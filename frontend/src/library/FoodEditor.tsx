import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api } from "../api";
import { Button, Input } from "../ui";
import { checked, ErrorNotice, useRequestKey } from "../requests";
import { states, type Food } from "./types";
const nutrient = z.number().min(0).max(100);
const schema = z.object({
  name: z.string().trim().min(1).max(200),
  category: z.string().trim().min(1).max(200),
  state: z.enum(["raw", "cooked", "ready_to_eat"]),
  source: z.string().trim().min(1).max(1000),
  energyKcal: z.number().min(0).max(1000),
  proteinG: nutrient,
  fatG: nutrient,
  carbohydrateG: nutrient,
  isDemo: z.boolean(),
  enabled: z.boolean(),
});
export function FoodEditor({
  item,
  saved,
}: {
  item?: Food;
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
      category: item?.category ?? "",
      state: item?.state ?? "raw",
      source: item?.source ?? "",
      energyKcal: item?.energyKcal ?? NaN,
      proteinG: item?.proteinG ?? NaN,
      fatG: item?.fatG ?? NaN,
      carbohydrateG: item?.carbohydrateG ?? NaN,
      isDemo: item?.isDemo ?? false,
      enabled: item?.enabled ?? true,
    },
  });
  return (
    <article>
      <h2>{item ? "编辑食物" : "新增食物"}</h2>
      <p>
        所有营养数据均以每 100 g
        为单位，能量采用来源值。示例请明确标记，不能冒充真实营养数据。
      </p>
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
            const { enabled, ...rest } = values;
            const body = { ...rest, unit: "per_100g" as const };
            if (item) {
              const result = checked(
                await api.PUT("/api/v1/admin/library/foods/{foodId}", {
                  params: {
                    path: { foodId: item.id },
                    header: { "X-FitNourish-Request": "web" },
                  },
                  body: { ...body, enabled, revision: revision! },
                }),
              );
              setRevision(result.revision);
              reset(result);
            } else {
              checked(
                await api.POST("/api/v1/admin/library/foods", {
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
            id="food-name"
            label="食物名称"
            required
            maxLength={200}
            {...register("name")}
          />
          <Input
            id="food-category"
            label="食物分类"
            required
            maxLength={200}
            {...register("category")}
          />
          <label htmlFor="food-state">生熟状态</label>
          <select id="food-state" {...register("state")}>
            {Object.entries(states).map(([key, text]) => (
              <option key={key} value={key}>
                {text}
              </option>
            ))}
          </select>
          <label htmlFor="food-unit">营养单位</label>
          <select id="food-unit" value="per_100g" disabled>
            <option value="per_100g">每 100 g</option>
          </select>
          {(
            [
              ["energyKcal", "能量（kcal）"],
              ["proteinG", "蛋白质（g）"],
              ["fatG", "脂肪（g）"],
              ["carbohydrateG", "碳水化合物（g）"],
            ] as const
          ).map(([key, label]) => (
            <Input
              key={key}
              id={`food-${key}`}
              label={label}
              type="number"
              min="0"
              step="any"
              required
              {...register(key, { valueAsNumber: true })}
            />
          ))}
          <Input
            id="food-source"
            label="数据来源"
            required
            maxLength={1000}
            {...register("source")}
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
            <p role="alert">请填写完整的食物信息、来源与非负营养值。</p>
          )}
          <Button>{item ? "保存新版本" : "创建食物"}</Button>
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
