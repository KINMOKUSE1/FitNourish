import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Link,
  useLoaderData,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, type ApiError, type Identity } from "./api";
import type { components } from "./api.generated";
import { Button } from "./ui";

type Profile = components["schemas"]["ProfileView"];
type Step = Profile["resumeStep"];
type Field = {
  name: string;
  label: string;
  type?: string;
  options?: [string, string][];
  numeric?: boolean;
  hint?: string;
  multi?: boolean;
  when?: { field: string; value: string };
  maxLength?: number;
};
const titles: Record<Step, string> = {
  basic: "基础资料",
  goal: "目标",
  training: "训练条件",
  diet: "饮食条件",
  health: "健康限制",
};
const fields: Record<Step, Field[]> = {
  basic: [
    { name: "displayName", label: "昵称" },
    { name: "birthDate", label: "出生日期", type: "date" },
    {
      name: "sex",
      label: "性别",
      options: [
        ["female", "女"],
        ["male", "男"],
        ["other", "其他"],
        ["undisclosed", "不愿透露"],
      ],
    },
    { name: "heightCm", label: "身高（cm）", numeric: true },
    {
      name: "weightKg",
      label: "当前体重（kg）",
      numeric: true,
      hint: "首次填写或更改数值会新增测量；留空不删除已有测量。",
    },
    { name: "bodyFatPercent", label: "体脂率（%，选填）", numeric: true },
    { name: "waistCm", label: "腰围（cm，选填）", numeric: true },
    { name: "hipCm", label: "臀围（cm，选填）", numeric: true },
    { name: "chestCm", label: "胸围（cm，选填）", numeric: true },
  ],
  goal: [
    { name: "primaryGoal", label: "主要目标", maxLength: 200 },
    { name: "targetWeightKg", label: "目标体重（kg，选填）", numeric: true },
    { name: "deadline", label: "目标期限（选填）", type: "date" },
    { name: "otherGoals", label: "其他目标（选填）", type: "textarea" },
  ],
  training: [
    {
      name: "experience",
      label: "训练经验",
      options: [
        ["beginner", "初学"],
        ["intermediate", "有训练经验"],
        ["advanced", "经验丰富"],
      ],
    },
    { name: "daysPerWeek", label: "每周可练天数", numeric: true },
    { name: "sessionMinutes", label: "单次时长（分钟）", numeric: true },
    { name: "location", label: "训练场所" },
    {
      name: "activityLevel",
      label: "日常活动水平",
      options: [
        ["sedentary", "久坐为主"],
        ["light", "轻度活动"],
        ["moderate", "中等活动"],
        ["high", "活动较多"],
      ],
    },
    {
      name: "availableDays",
      label: "可练星期（选填）",
      multi: true,
      options: [
        ["mon", "周一"],
        ["tue", "周二"],
        ["wed", "周三"],
        ["thu", "周四"],
        ["fri", "周五"],
        ["sat", "周六"],
        ["sun", "周日"],
      ],
    },
    { name: "equipment", label: "可用器械（选填）", type: "textarea" },
    { name: "preferences", label: "训练偏好（选填）", type: "textarea" },
  ],
  diet: [
    { name: "dietType", label: "饮食类型" },
    { name: "mealsPerDay", label: "每日餐次", numeric: true },
    {
      name: "allergies",
      label: "过敏情况",
      options: [
        ["none", "无已知过敏"],
        ["known", "有已知过敏"],
        ["unknown", "未知，待确认"],
      ],
    },
    {
      name: "allergyDetails",
      label: "过敏情况描述",
      type: "textarea",
      when: { field: "allergies", value: "known" },
    },
    { name: "restrictions", label: "忌口（选填）", type: "textarea" },
    { name: "preferences", label: "饮食偏好（选填）", type: "textarea" },
    { name: "cooking", label: "烹饪条件（选填）" },
    { name: "budget", label: "饮食预算（选填）" },
  ],
  health: [
    {
      name: "status",
      label: "伤病或运动限制",
      options: [
        ["none", "无已知限制"],
        ["known", "有伤病或运动限制"],
        ["unknown", "未知，待确认"],
      ],
    },
    {
      name: "details",
      label: "伤病或运动限制描述",
      type: "textarea",
      when: { field: "status", value: "known" },
    },
    { name: "precautions", label: "其他注意事项（选填）", type: "textarea" },
  ],
};
class ProfileFailure extends Error {
  code: string;
  fields?: ApiError["fields"];
  constructor(error: ApiError) {
    const text: Record<string, string> = {
      REVISION_CONFLICT:
        "档案已有新的版本。输入已保留，请重新载入已保存版本后核对。",
      RESOURCE_NOT_FOUND: "内容不存在或已无权访问。",
      RELATIONSHIP_CHANGED: "指导关系已经变化，请从学员名单重新进入。",
      KEY_REUSED: "这次建议已发送，请核对后重新发送。",
    };
    super(text[error.code] ?? error.message);
    this.code = error.code;
    this.fields = error.fields;
  }
}
function checked<T>(result: { data?: T; error?: ApiError }): T {
  if (result.error) throw new ProfileFailure(result.error);
  return result.data as T;
}
function ErrorNotice({ error }: { error: unknown }) {
  const cache = useQueryClient();
  const navigate = useNavigate();
  useEffect(() => {
    if (
      error instanceof ProfileFailure &&
      ["SESSION_EXPIRED", "PASSWORD_CHANGE_REQUIRED"].includes(error.code)
    ) {
      cache.clear();
      navigate(error.code === "SESSION_EXPIRED" ? "/login" : "/password", {
        replace: true,
      });
    }
  }, [error, cache, navigate]);
  return error ? (
    <p role="alert">
      {error instanceof ProfileFailure
        ? error.message
        : "无法连接服务，请重试。"}
    </p>
  ) : null;
}
function useMyProfile(me: Identity) {
  const query = useQuery({
    queryKey: ["student-profile", me.id],
    queryFn: async () => checked(await api.GET("/api/v1/me/profile")),
  });
  useRefreshOnFocus(query.refetch);
  return query;
}
function useRefreshOnFocus(refetch: () => Promise<unknown>, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const refresh = () => {
      if (document.visibilityState !== "hidden") void refetch();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [refetch, enabled]);
}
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
    candidate && candidate in titles
      ? (candidate as Step)
      : (query.data?.resumeStep ?? "basic");
  return (
    <section className="card home">
      <h1>学员档案</h1>
      <p>
        <Link to="/student">返回首页</Link>
      </p>
      <p>
        每步点击保存后可中断并继续。必填缺项不会阻止保存，未保存的输入不会保留。
      </p>
      <ErrorNotice error={query.error} />
      {query.isPending && <p role="status">正在载入档案…</p>}
      {!query.error && query.data && (
        <ProfileForm
          key={step}
          profile={query.data}
          step={step}
          reload={query.refetch}
        />
      )}
      {!query.error && query.data && <ProfileAdvice />}
    </section>
  );
}
function PreparationStatus({
  profile,
  compact = false,
  editable = true,
}: {
  profile: Profile;
  compact?: boolean;
  editable?: boolean;
}) {
  return (
    <section aria-label="资料准备状态">
      {(["training", "nutrition"] as const).map((kind) => {
        const state = profile.readiness[kind];
        return (
          <div key={kind}>
            <p>
              {kind === "training" ? "训练" : "营养"}资料：
              {state.ready ? "已齐全" : `尚缺 ${state.missingFields.length} 项`}
            </p>
            {!compact && !state.ready && (
              <details>
                <summary>
                  查看{kind === "training" ? "训练" : "营养"}缺项
                </summary>
                <ul>
                  {state.missingFields.map((item) => (
                    <li key={item.path}>
                      {editable ? (
                        <Link to={`/student/profile?step=${item.step}`}>
                          {item.label}
                        </Link>
                      ) : (
                        item.label
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        );
      })}
      {!compact && (
        <>
          <p>资料齐全后仍需教练审核，计划交付还会检查指导关系与具体内容。</p>
          {profile.warnings.map((text) => (
            <p className="notice" key={text}>
              {text}
            </p>
          ))}
        </>
      )}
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
        <fieldset disabled={isSubmitting} className="step-fields">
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
                {error instanceof ProfileFailure &&
                  error.fields?.[`${step}.${field.name}`] && (
                    <small role="alert">请检查{field.label}的填写。</small>
                  )}
              </div>
            ))}
        </fieldset>
        <Button disabled={isSubmitting}>保存本步</Button>
      </form>
      <Button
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

export function CoachStudentProfilePage() {
  const me = useLoaderData<Identity>();
  const { studentId = "" } = useParams();
  const [params] = useSearchParams();
  return (
    <CoachStudentContent
      key={`${me.id}:${studentId}:${params.get("relationshipId")}`}
      studentId={studentId}
    />
  );
}
function CoachStudentContent({ studentId }: { studentId: string }) {
  const me = useLoaderData<Identity>();
  const cache = useQueryClient();
  const [params] = useSearchParams();
  const relationshipId = params.get("relationshipId") ?? undefined;
  const [accessError, setAccessError] = useState<unknown>();
  const query = useQuery({
    queryKey: [
      "student-profile",
      me.id,
      studentId,
      relationshipId ?? "current",
    ],
    enabled: !accessError,
    queryFn: async () =>
      checked(
        await api.GET("/api/v1/students/{studentId}/profile", {
          params: { path: { studentId }, query: { relationshipId } },
        }),
      ),
  });
  useRefreshOnFocus(query.refetch, !accessError);
  const unavailable = (reason: unknown) => {
    setAccessError(reason);
    cache.removeQueries({ queryKey: ["student-profile", me.id, studentId] });
    cache.removeQueries({
      queryKey: ["profile-suggestions", me.id, studentId],
    });
  };
  return (
    <section className="card home">
      <h1>学员档案（只读）</h1>
      <p>
        <Link to="/coach/relationships">返回学员名单</Link>
      </p>
      <p>资料由学员本人维护。你可以提出修改建议，不能改写学员自述。</p>
      <ErrorNotice error={accessError ?? query.error} />
      {!accessError && query.isPending && <p role="status">正在载入档案…</p>}
      {!accessError && !query.error && query.data && (
        <>
          <PreparationStatus profile={query.data} editable={false} />
          {(Object.keys(titles) as Step[]).map((step) => (
            <article key={step}>
              <h2>{titles[step]}</h2>
              <dl className="profile-readonly">
                {fields[step].map((field) => {
                  const value = (query.data![step] as Record<string, unknown>)[
                    field.name
                  ];
                  const format = (item: unknown) =>
                    field.options?.find(([key]) => key === item)?.[1] ??
                    String(item);
                  return (
                    <div key={field.name}>
                      <dt>{field.label}</dt>
                      <dd>
                        {value == null ||
                        value === "" ||
                        (Array.isArray(value) && value.length === 0)
                          ? "暂未填写"
                          : Array.isArray(value)
                            ? value.map(format).join("、")
                            : format(value)}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </article>
          ))}
          {query.data.relationshipId && (
            <ProfileAdvice
              studentId={studentId}
              relationshipId={query.data.relationshipId}
              onUnavailable={unavailable}
            />
          )}
          {query.data.relationshipId && (
            <PrivateNoteEditor
              key={query.data.relationshipId}
              relationshipId={query.data.relationshipId}
            />
          )}
        </>
      )}
    </section>
  );
}
export function PrivateNotePage() {
  const me = useLoaderData<Identity>();
  const { relationshipId = "" } = useParams();
  return (
    <section className="card home">
      <h1>我的私人备注</h1>
      <p>
        <Link to="/coach/relationships">返回学员名单</Link>
      </p>
      <PrivateNoteEditor
        key={`${me.id}:${relationshipId}`}
        relationshipId={relationshipId}
      />
    </section>
  );
}
function PrivateNoteEditor({ relationshipId }: { relationshipId: string }) {
  const me = useLoaderData<Identity>();
  const query = useQuery({
    queryKey: ["private-note", me.id, relationshipId],
    queryFn: async () =>
      checked(
        await api.GET("/api/v1/relationships/{relationshipId}/private-note", {
          params: { path: { relationshipId } },
        }),
      ),
  });
  useRefreshOnFocus(query.refetch);
  return (
    <section aria-label="教练私人备注">
      <h2>教练私人备注</h2>
      <p>
        仅你可读写，学员和其他教练均不可见。备注归属这段指导关系，更换或重新绑定不会带入新关系。
      </p>
      <ErrorNotice error={query.error} />
      {!query.error && query.data && (
        <PrivateNoteForm
          note={query.data}
          relationshipId={relationshipId}
          reload={query.refetch}
        />
      )}
    </section>
  );
}
function PrivateNoteForm({
  note,
  relationshipId,
  reload,
}: {
  note: components["schemas"]["NoteView"];
  relationshipId: string;
  reload: () => Promise<{ data?: components["schemas"]["NoteView"] }>;
}) {
  const me = useLoaderData<Identity>();
  const cache = useQueryClient();
  const [revision, setRevision] = useState(note.revision);
  const [error, setError] = useState<unknown>();
  const [saved, setSaved] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(z.object({ body: z.string().max(8000) })),
    defaultValues: { body: note.body },
  });
  return (
    <>
      <ErrorNotice error={error} />
      {saved && <p role="status">私人备注已保存，仅你可见。</p>}
      {note.revision !== revision && (
        <p role="alert">私人备注已有新版本，当前输入仍保留。</p>
      )}
      <form
        onSubmit={handleSubmit(async (values) => {
          setError(undefined);
          setSaved(false);
          try {
            const updated = checked(
              await api.PUT(
                "/api/v1/relationships/{relationshipId}/private-note",
                {
                  params: {
                    path: { relationshipId },
                    header: { "X-FitNourish-Request": "web" },
                  },
                  body: { revision, body: values.body },
                },
              ),
            );
            cache.setQueryData(
              ["private-note", me.id, relationshipId],
              updated,
            );
            setRevision(updated.revision);
            reset({ body: updated.body });
            setSaved(true);
          } catch (reason) {
            setError(reason);
          }
        })}
      >
        <div className="field">
          <label htmlFor="coach-private-note">我的私人备注</label>
          <textarea
            id="coach-private-note"
            maxLength={8000}
            disabled={isSubmitting}
            {...register("body")}
          />
        </div>
        <Button disabled={isSubmitting}>保存私人备注</Button>
      </form>
      <Button
        type="button"
        onClick={async () => {
          if (
            isDirty &&
            !window.confirm("重新载入会替换当前未保存备注，确定继续？")
          )
            return;
          const result = await reload();
          if (result.data) {
            setRevision(result.data.revision);
            reset({ body: result.data.body });
            setError(undefined);
            setSaved(false);
          }
        }}
      >
        重新载入私人备注
      </Button>
    </>
  );
}

function ProfileAdvice({
  studentId,
  relationshipId,
  onUnavailable,
}: {
  studentId?: string;
  relationshipId?: string;
  onUnavailable?: (reason: unknown) => void;
}) {
  const me = useLoaderData<Identity>();
  const [cursor, setCursor] = useState<string>();
  const query = useQuery({
    queryKey: [
      "profile-suggestions",
      me.id,
      studentId ?? "self",
      relationshipId ?? "history",
      cursor,
    ],
    queryFn: async () =>
      studentId
        ? checked(
            await api.GET("/api/v1/students/{studentId}/profile-suggestions", {
              params: {
                path: { studentId },
                query: { cursor, relationshipId },
              },
            }),
          )
        : checked(
            await api.GET("/api/v1/me/profile-suggestions", {
              params: { query: { cursor } },
            }),
          ),
  });
  useRefreshOnFocus(query.refetch);
  return (
    <section id="suggestions" aria-label="档案修改建议">
      <h2>档案修改建议</h2>
      <p>建议不直接改写档案，最终由学员确认并自行填写。</p>
      <ErrorNotice error={query.error} />
      {!query.error &&
        query.data?.items.map((item) => (
          <article className="list-item" key={item.id}>
            <p>
              {item.coachDisplayName} ·{" "}
              {new Date(item.createdAt).toLocaleString()}
              {item.relationshipEnded ? " · 历史指导关系" : ""}
            </p>
            <p className="advice-body">{item.body}</p>
            {me.role === "student" && item.step && (
              <Link to={`/student/profile?step=${item.step}`}>
                去补充{titles[item.step]}
              </Link>
            )}
          </article>
        ))}
      {query.data?.items.length === 0 && <p>暂无档案建议。</p>}
      {query.data?.nextCursor && (
        <Button
          type="button"
          onClick={() => setCursor(query.data!.nextCursor!)}
        >
          下一页建议
        </Button>
      )}
      {cursor && (
        <Button type="button" onClick={() => setCursor(undefined)}>
          返回建议第一页
        </Button>
      )}
      {studentId && relationshipId && (
        <SuggestionForm
          studentId={studentId}
          relationshipId={relationshipId}
          reload={query.refetch}
          onUnavailable={onUnavailable}
        />
      )}
    </section>
  );
}
function SuggestionForm({
  studentId,
  relationshipId,
  reload,
  onUnavailable,
}: {
  studentId: string;
  relationshipId: string;
  reload: () => Promise<unknown>;
  onUnavailable?: (reason: unknown) => void;
}) {
  const [error, setError] = useState<unknown>();
  const [sent, setSent] = useState(false);
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(
      z.object({
        body: z
          .string()
          .trim()
          .min(1, "请填写修改建议")
          .max(2000, "修改建议最多 2000 字"),
        step: z.string(),
      }),
    ),
    defaultValues: { body: "", step: "" },
  });
  return (
    <>
      <ErrorNotice error={error} />
      {sent && <p role="status">建议已发送，档案仍由学员本人修改。</p>}
      <form
        onSubmit={(event) => {
          void handleSubmit(async (values) => {
            setError(undefined);
            setSent(false);
            const fingerprint = JSON.stringify(values);
            if (attempt.current?.fingerprint !== fingerprint)
              attempt.current = { fingerprint, key: crypto.randomUUID() };
            try {
              checked(
                await api.POST(
                  "/api/v1/students/{studentId}/profile-suggestions",
                  {
                    params: {
                      path: { studentId },
                      header: {
                        "X-FitNourish-Request": "web",
                        "Idempotency-Key": attempt.current!.key,
                      },
                    },
                    body: {
                      body: values.body,
                      step: values.step ? (values.step as Step) : null,
                      expectedRelationshipId: relationshipId,
                    },
                  },
                ),
              );
              reset({ body: "", step: "" });
              attempt.current = null;
              setSent(true);
              await reload();
            } catch (reason) {
              if (
                reason instanceof ProfileFailure &&
                ["RESOURCE_NOT_FOUND", "RELATIONSHIP_CHANGED"].includes(
                  reason.code,
                )
              )
                onUnavailable?.(reason);
              setError(reason);
            }
          })(event);
        }}
      >
        <fieldset className="step-fields" disabled={isSubmitting}>
          <div className="field">
            <label htmlFor="profile-suggestion">给学员的修改建议</label>
            <textarea
              id="profile-suggestion"
              maxLength={2000}
              {...register("body")}
            />
            {errors.body && <small role="alert">{errors.body.message}</small>}
          </div>
          <div className="field">
            <label htmlFor="suggestion-step">建议对应步骤</label>
            <select id="suggestion-step" {...register("step")}>
              <option value="">整体建议</option>
              {(Object.keys(titles) as Step[]).map((step) => (
                <option key={step} value={step}>
                  {titles[step]}
                </option>
              ))}
            </select>
          </div>
          <Button>发送修改建议</Button>
        </fieldset>
      </form>
    </>
  );
}
