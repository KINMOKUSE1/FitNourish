import { useRef, useState } from "react";
import { Link } from "react-router";
import { Save, ChevronRight } from "lucide-react";
import { Root as Label } from "@radix-ui/react-label";
import { Button } from "../../preview/ui/button";
import { Input } from "../../preview/ui/input";
import { Textarea } from "../../preview/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../preview/ui/select";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "../../preview/ui/sheet";
import { fields, titles, type Profile, type Step } from "../profiles/fields";
import { valuesFor, type ProfileValues } from "../profiles/form-values";
import { saveProfile } from "../profiles/mutations";
import { ApiFailure, ErrorNotice } from "../requests";
import { businessToday } from "../business-time";
import { useEditorExit } from "./useEditorExit";
export type EditableProfileStep = Exclude<Step, "goal">;
const bounds: Record<string, [number, number]> = {
  heightCm: [0.01, 300],
  weightKg: [0.01, 500],
  bodyFatPercent: [0, 100],
  waistCm: [0.01, 300],
  hipCm: [0.01, 300],
  chestCm: [0.01, 300],
  daysPerWeek: [1, 7],
  sessionMinutes: [1, 600],
  mealsPerDay: [1, 12],
};
export function StudentProfileEditor({
  profile,
  step,
  close,
  saved,
  reload,
}: {
  profile: Profile;
  step: EditableProfileStep;
  close: () => void;
  saved: (profile: Profile) => void;
  reload: () => Promise<Profile | undefined>;
}) {
  const [baseline, setBaseline] = useState(profile),
    [values, setValues] = useState<ProfileValues>(() =>
      valuesFor(profile, step),
    ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>(),
    [validation, setValidation] = useState("");
  const lock = useRef(false),
    initial = useRef(JSON.stringify(values));
  const list = fields[step].filter(
    (f) =>
      step !== "basic" ||
      ["displayName", "birthDate", "sex", "heightCm"].includes(f.name) ||
      (f.name === "weightKg" && profile.basic.weightKg == null),
  );
  const exit = useEditorExit(
    JSON.stringify(values) !== initial.current,
    busy,
    close,
  );
  const change = (name: string, value: string | string[]) => {
    setValidation("");
    setValues((v) => ({ ...v, [name]: value }));
  };
  return (
    <>
      <Sheet open onOpenChange={exit.onOpenChange}>
        <SheetContent
          side="bottom"
          className="student-sheet max-h-[92dvh] gap-0 rounded-t-3xl"
        >
          <SheetHeader>
            <SheetTitle>{titles[step]}</SheetTitle>
            <SheetDescription>
              {step === "basic"
                ? "让教练更了解你"
                : step === "training"
                  ? "按你实际能安排的时间和条件填写"
                  : step === "diet"
                    ? "记录日常饮食习惯和需要避开的食物"
                    : "把需要注意的情况告诉教练"}
            </SheetDescription>
          </SheetHeader>
          <form
            className="student-editor-form"
            noValidate
            onSubmit={async (event) => {
              event.preventDefault();
              if (lock.current) return;
              setValidation("");
              for (const field of list) {
                const v = values[field.name];
                if (field.numeric && typeof v === "string" && v.trim()) {
                  const value = Number(v),
                    range = bounds[field.name];
                  if (
                    !Number.isFinite(value) ||
                    (range && (value < range[0] || value > range[1])) ||
                    (["daysPerWeek", "sessionMinutes", "mealsPerDay"].includes(
                      field.name,
                    ) &&
                      !Number.isInteger(value))
                  ) {
                    setValidation(
                      `请检查${field.label}的数值${range ? `，范围为${range[0]}—${range[1]}` : ""}`,
                    );
                    return;
                  }
                }
              }
              if (
                typeof values.birthDate === "string" &&
                values.birthDate > businessToday()
              ) {
                setValidation("出生日期不能晚于今天");
                return;
              }
              lock.current = true;
              setBusy(true);
              setError(undefined);
              try {
                const updated = await saveProfile(
                  step,
                  values,
                  baseline.revision,
                  list.map((f) => f.name),
                );
                initial.current = JSON.stringify(valuesFor(updated, step));
                saved(updated);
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
                {list
                  .filter(
                    (f) => !f.when || values[f.when.field] === f.when.value,
                  )
                  .map((field) => (
                    <div className="student-profile-field" key={field.name}>
                      <Label
                        htmlFor={
                          field.multi
                            ? undefined
                            : `student-profile-${field.name}`
                        }
                      >
                        {field.label.replace("（%，选填）", "（%）")}
                      </Label>
                      {field.multi ? (
                        <div
                          className="student-week-options"
                          role="group"
                          aria-label={field.label}
                        >
                          {field.options!.map(([value, label]) => {
                            const chosen = Array.isArray(values[field.name])
                              ? (values[field.name] as string[])
                              : [];
                            return (
                              <Button
                                type="button"
                                key={value}
                                variant="outline"
                                size="sm"
                                aria-pressed={chosen.includes(value)}
                                onClick={() =>
                                  change(
                                    field.name,
                                    chosen.includes(value)
                                      ? chosen.filter((v) => v !== value)
                                      : [...chosen, value],
                                  )
                                }
                              >
                                {label}
                              </Button>
                            );
                          })}
                        </div>
                      ) : field.options ? (
                        <Select
                          value={String(values[field.name] || "__empty")}
                          onValueChange={(v) =>
                            change(field.name, v === "__empty" ? "" : v)
                          }
                        >
                          <SelectTrigger
                            id={`student-profile-${field.name}`}
                            className="h-11 w-full bg-white text-base"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__empty">暂未填写</SelectItem>
                            {field.options.map(([value, label]) => (
                              <SelectItem value={value} key={value}>
                                {label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : field.type === "textarea" ? (
                        <Textarea
                          id={`student-profile-${field.name}`}
                          className="min-h-24 text-base md:text-base"
                          maxLength={field.maxLength ?? 1000}
                          value={String(values[field.name] ?? "")}
                          onChange={(e) => change(field.name, e.target.value)}
                        />
                      ) : (
                        <Input
                          id={`student-profile-${field.name}`}
                          className="h-11 text-base md:text-base"
                          type={
                            field.numeric ? "number" : (field.type ?? "text")
                          }
                          inputMode={field.numeric ? "decimal" : undefined}
                          min={
                            field.numeric ? bounds[field.name]?.[0] : undefined
                          }
                          max={
                            field.type === "date"
                              ? businessToday()
                              : field.numeric
                                ? bounds[field.name]?.[1]
                                : undefined
                          }
                          step={
                            field.numeric
                              ? [
                                  "daysPerWeek",
                                  "sessionMinutes",
                                  "mealsPerDay",
                                ].includes(field.name)
                                ? 1
                                : "0.01"
                              : undefined
                          }
                          maxLength={
                            field.maxLength ??
                            (field.name === "displayName" ? 100 : 1000)
                          }
                          value={String(values[field.name] ?? "")}
                          onChange={(e) => change(field.name, e.target.value)}
                        />
                      )}
                    </div>
                  ))}
                {step === "basic" && (
                  <Link
                    className="student-profile-body-link"
                    to="/student/body"
                  >
                    体重、体脂与围度记录
                    <ChevronRight size={16} />
                  </Link>
                )}
              </fieldset>
              <ErrorNotice error={error} />
              {validation && <p role="alert">{validation}</p>}
              {error instanceof ApiFailure &&
                error.code === "REVISION_CONFLICT" && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={async () => {
                      const latest = await reload();
                      if (latest) {
                        setBaseline(latest);
                        const next = valuesFor(latest, step);
                        setValues(next);
                        initial.current = JSON.stringify(next);
                        setError(undefined);
                        setValidation("");
                      }
                    }}
                  >
                    载入已保存的资料
                  </Button>
                )}
            </div>
            <div className="student-sheet-action">
              <Button className="student-primary w-full" disabled={busy}>
                {busy ? "正在保存…" : "保存资料"}
                <Save size={18} />
              </Button>
              <p className="student-save-hint">暂时不清楚的项目可以留空</p>
            </div>
          </form>
        </SheetContent>
      </Sheet>
      {exit.confirmation}
    </>
  );
}
