import { useMyProfile } from "./useMyProfile";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useLoaderData, useSearchParams } from "react-router";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, type Identity } from "../api";
import { Button } from "../ui";
import { fields, titles, type Profile, type Step } from "./fields";
import { checked, ErrorNotice, ApiFailure } from "../requests";
import { PreparationStatus } from "./Readiness";
import { ProfileAdvice } from "./Advice";
import { Avatar } from "../avatars/Avatar";

export function ProfileSummary() {
  const me = useLoaderData<Identity>();
  const query = useMyProfile(me);
  if (query.error) return <ErrorNotice error={query.error} />;
  return (
    <aside aria-label="档案完成度">
      {query.data && (
        <p>
          档案完成度：{query.data.completion.completed}/
          {query.data.completion.required}（{query.data.completion.percent}%）
        </p>
      )}
      {query.data && <PreparationStatus profile={query.data} compact />}
      <Link to="/student/profile">
        {query.data?.revision ? "继续填写档案" : "开始填写档案"}
      </Link>
      <p>
        <Link to="/student/body">身体测量与阶段目标</Link>
      </p>
    </aside>
  );
}
export function StudentProfilePage() {
  const me = useLoaderData<Identity>();
  return <StudentProfileContent key={me.id} />;
}
function StudentProfileContent() {
  const me = useLoaderData<Identity>();
  const query = useMyProfile(me);
  const [params] = useSearchParams();
  const candidate = params.get("step");
  const step =
    candidate && Object.hasOwn(titles, candidate)
      ? (candidate as Step)
      : (query.data?.resumeStep ?? "basic");
  return (
    <section className="card home questionnaire">
      <h1>学员档案</h1>

      <p>
        <Link to="/student">返回首页</Link> · <a href="#my-avatar">头像设置</a>
      </p>
      <p>
        每步点击保存后可中断并继续。必填缺项不会阻止保存，未保存的输入不会保留。
      </p>
      <ErrorNotice error={query.error} />
      {query.isPending && <p role="status">正在载入档案…</p>}
      {!query.error &&
      query.data &&
      step === "goal" &&
      query.data.currentGoalId ? (
        <>
          <h2>阶段目标</h2>
          <p>已有阶段目标，请到目标页面调整以保留历史。</p>
          <Link to="/student/body">查看或调整阶段目标</Link>
          <p>
            <Link to="/student/profile?step=training">继续训练情况</Link>
          </p>
        </>
      ) : (
        !query.error &&
        query.data && (
          <ProfileForm
            key={step}
            profile={query.data}
            step={step}
            reload={query.refetch}
          />
        )
      )}
      {!query.error && query.data && <ProfileAdvice />}
      <div id="my-avatar">
        <Avatar accountId={me.id} editable />
      </div>
    </section>
  );
}

const formSchema = z.record(
  z.string(),
  z.union([z.string(), z.array(z.string())]),
);
function valuesFor(
  profile: Profile,
  step: Step,
): Record<string, string | string[]> {
  const group = profile[step] as Record<string, unknown>;
  return Object.fromEntries(
    fields[step].map((field) => [
      field.name,
      field.multi
        ? ((group[field.name] as string[] | null) ?? [])
        : group[field.name] == null
          ? ""
          : String(group[field.name]),
    ]),
  );
}
function ProfileForm({
  profile,
  step,
  reload,
}: {
  profile: Profile;
  step: Step;
  reload: () => Promise<{ data?: Profile }>;
}) {
  const me = useLoaderData<Identity>();
  const cache = useQueryClient();
  const [, setParams] = useSearchParams();
  const [baseline, setBaseline] = useState(profile);
  const [error, setError] = useState<unknown>();
  const [saved, setSaved] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: valuesFor(profile, step),
  });
  const watched = useWatch({ control });
  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);
  return (
    <>
      <p>
        档案完成度：{profile.completion.completed}/{profile.completion.required}
        （{profile.completion.percent}%）
      </p>
      <PreparationStatus profile={profile} />
      <nav className="actions" aria-label="档案步骤">
        {(Object.keys(titles) as Step[]).map((name) => (
          <Button
            key={name}
            type="button"
            aria-current={name === step ? "step" : undefined}
            onClick={() => {
              if (
                !isDirty ||
                window.confirm("当前步骤有未保存的更改，确定离开？")
              )
                setParams({ step: name });
            }}
          >
            {titles[name]}
          </Button>
        ))}
      </nav>
      <h2>{titles[step]}</h2>
      {step === "basic" && (
        <p>身体数值按测量记录保存。留空会保留已有测量，修改数值会新增记录。</p>
      )}
      <ErrorNotice error={error} />
      {saved && <p role="status">本步已保存。</p>}
      {profile.revision !== baseline.revision && (
        <p role="alert">服务器上已有新版本，当前输入仍保留。</p>
      )}
      <form
        noValidate
        onSubmit={handleSubmit(async (values) => {
          setSaved(false);
          setError(undefined);
          const group = Object.fromEntries(
            fields[step].map((field) => {
              const value = values[field.name];
              return [
                field.name,
                Array.isArray(value)
                  ? value
                  : value.trim() === ""
                    ? null
                    : field.numeric
                      ? Number(value)
                      : value.trim(),
              ];
            }),
          );
          try {
            const updated = checked(
              await api.PATCH("/api/v1/me/profile", {
                params: { header: { "X-FitNourish-Request": "web" } },
                body: {
                  revision: baseline.revision,
                  resumeStep: step,
                  [step]: group,
                },
              }),
            );
            cache.setQueryData(["student-profile", me.id], updated);
            setBaseline(updated);
            reset(valuesFor(updated, step));
            setSaved(true);
          } catch (reason) {
            setError(reason);
          }
        })}
      >
        <fieldset disabled={isSubmitting} className="step-fields questions">
          {fields[step]
            .filter(
              (field) =>
                !field.when || watched[field.when.field] === field.when.value,
            )
            .map((field) => (
              <div className="field" key={field.name}>
                <label htmlFor={`profile-${field.name}`}>{field.label}</label>
                {field.multi ? (
                  <div
                    role="group"
                    aria-label={field.label}
                    className="weekday-options"
                  >
                    {field.options!.map(([value, label]) => (
                      <label className="check" key={value}>
                        <input
                          type="checkbox"
                          value={value}
                          {...register(field.name)}
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                ) : field.options ? (
                  <select
                    id={`profile-${field.name}`}
                    {...register(field.name)}
                  >
                    <option value="">暂未填写</option>
                    {field.options.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                ) : field.type === "textarea" ? (
                  <textarea
                    id={`profile-${field.name}`}
                    maxLength={field.maxLength ?? 1000}
                    {...register(field.name)}
                  />
                ) : (
                  <input
                    id={`profile-${field.name}`}
                    type={field.numeric ? "number" : (field.type ?? "text")}
                    step={field.numeric ? "any" : undefined}
                    maxLength={
                      field.maxLength ??
                      (field.name === "displayName" ? 100 : 1000)
                    }
                    {...register(field.name)}
                  />
                )}
                {field.hint && <small>{field.hint}</small>}
                {error instanceof ApiFailure &&
                  error.fields?.[`${step}.${field.name}`] && (
                    <small role="alert">请检查{field.label}的填写。</small>
                  )}
              </div>
            ))}
        </fieldset>
        <Button disabled={isSubmitting}>保存本步</Button>
      </form>
      <Button
        className="secondary"
        type="button"
        onClick={async () => {
          if (
            isDirty &&
            !window.confirm("重新载入会替换当前未保存输入，确定继续？")
          )
            return;
          const result = await reload();
          if (result.data) {
            setBaseline(result.data);
            reset(valuesFor(result.data, step));
            setError(undefined);
            setSaved(false);
          }
        }}
      >
        重新载入已保存版本
      </Button>
      <p>
        <Link to="/student">暂时跳过，返回首页</Link>
      </p>
    </>
  );
}
