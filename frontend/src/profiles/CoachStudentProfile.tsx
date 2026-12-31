import { LearnerNav } from "../Frame";
import {
  LockKeyhole,
  CircleCheck,
  UserRound,
  Salad,
  Dumbbell,
  HeartPulse,
  CircleAlert,
} from "lucide-react";
import { profileQuery } from "../private-queries";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLoaderData, useParams, useSearchParams } from "react-router";
import { type Identity } from "../api";
import { fields, titles, type Profile } from "./fields";
import { ErrorNotice, useRefreshOnFocus } from "../requests";

import { ProfileAdvice } from "./Advice";
import { PrivateNoteEditor } from "./PrivateNote";
import { OpenConversation } from "../messages/Entry";
import { Avatar } from "../avatars/Avatar";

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
    ...profileQuery(me.id, studentId, relationshipId),
    enabled: !accessError,
    refetchOnMount: false,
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
    <section className="fn-page fn-dossier">
      <ErrorNotice error={accessError ?? query.error} />
      {!accessError && query.isPending && <p role="status">正在载入档案…</p>}
      {!accessError && !query.error && query.data && (
        <>
          <header className="fn-heading">
            <div className="fn-line">
              <Avatar
                accountId={studentId}
                initials={query.data.basic.displayName || "学"}
              />
              <div>
                <h1 aria-label="学员档案（只读）">
                  {query.data.basic.displayName || "学员档案"}
                </h1>
                <small className="fn-label">
                  <LockKeyhole />
                  学员自述 · 只读
                </small>
              </div>
            </div>
            {query.data.relationshipId && (
              <OpenConversation relationshipId={query.data.relationshipId} />
            )}
          </header>
          <LearnerNav
            student={studentId}
            relation={query.data.relationshipId}
          />
          <section className="fn-panel fn-summary" aria-label="资料准备状态">
            <div>
              <small>主要目标</small>
              <h2>{query.data.goal.primaryGoal || "暂未填写"}</h2>
              <small>
                {query.data.goal.deadline
                  ? "目标期限 " + query.data.goal.deadline
                  : "未设目标期限"}
              </small>
            </div>
            {[
              ["身高", query.data.basic.heightCm, "cm"],
              ["当前体重", query.data.basic.weightKg, "kg"],
              ["目标体重", query.data.goal.targetWeightKg, "kg"],
            ].map(([label, value, unit]) => (
              <div key={label}>
                <small>{label}</small>
                <h2>
                  {value ?? "—"} {value != null && <small>{unit}</small>}
                </h2>
              </div>
            ))}
            <div className="fn-ready">
              {(["training", "nutrition"] as const).map((kind) => {
                const state = query.data!.readiness[kind];
                const label = kind === "training" ? "训练" : "营养";
                return state.ready ? (
                  <span className="fn-label" key={kind}>
                    <CircleCheck />
                    {label}资料齐全
                  </span>
                ) : (
                  <details key={kind}>
                    <summary>
                      <CircleAlert />
                      {label}尚缺 {state.missingFields.length} 项
                    </summary>
                    {state.missingFields.map((f) => (
                      <p key={f.path}>{f.label}</p>
                    ))}
                  </details>
                );
              })}
            </div>
          </section>
          {query.data.warnings.map((text) => (
            <p className="notice" key={text}>
              {text}
            </p>
          ))}
          <div className="fn-facts">
            <div className="fn-panel">
              <Facts profile={query.data} step="training" />
              <Facts profile={query.data} step="basic" />
            </div>
            <div className="fn-panel">
              <Facts profile={query.data} step="diet" />
              <Facts profile={query.data} step="health" />
              {query.data.goal.otherGoals && (
                <article className="fn-supplement">
                  <h2>其他目标</h2>
                  <p>{query.data.goal.otherGoals}</p>
                </article>
              )}
            </div>
          </div>
          <div className="fn-notes">
            {query.data.relationshipId && (
              <ProfileAdvice
                key={`advice:${query.data.relationshipId}`}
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
          </div>
        </>
      )}
    </section>
  );
}
const categories = {
  basic: UserRound,
  training: Dumbbell,
  diet: Salad,
  health: HeartPulse,
};
const units: Record<string, string> = {
  bodyFatPercent: "%",
  waistCm: "cm",
  hipCm: "cm",
  chestCm: "cm",
  daysPerWeek: "天",
  sessionMinutes: "分钟",
  mealsPerDay: "餐",
};
function Facts({
  profile,
  step,
}: {
  profile: Profile;
  step: keyof typeof categories;
}) {
  const Icon = categories[step];
  const data = profile[step] as Record<string, unknown>;
  const missing: string[] = [];
  const visible = fields[step].flatMap((field) => {
    if (["displayName", "heightCm", "weightKg"].includes(field.name)) return [];
    const value = data[field.name];
    const label = field.label.replace(/（.*?）/g, "");
    if (
      value == null ||
      value === "" ||
      (Array.isArray(value) && !value.length)
    ) {
      if (!field.when || data[field.when.field] === field.when.value)
        missing.push(label);
      return [];
    }
    const format = (item: unknown) =>
      field.options?.find(([key]) => key === item)?.[1] ?? String(item);
    return [
      <div key={field.name}>
        <dt>{label}</dt>
        <dd>
          {Array.isArray(value) ? value.map(format).join("、") : format(value)}
          {units[field.name] && <small>{units[field.name]}</small>}
        </dd>
      </div>,
    ];
  });
  return (
    <article>
      <h2>
        <Icon />
        {titles[step]}
      </h2>
      <dl>{visible}</dl>
      {!!missing.length && (
        <details>
          <summary>{missing.length} 项未填写</summary>
          <p>{missing.join("、")}</p>
        </details>
      )}
    </article>
  );
}
