import { profileQuery } from "../private-queries";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLoaderData, useParams, useSearchParams } from "react-router";
import { type Identity } from "../api";
import { fields, titles, type Step } from "./fields";
import { ErrorNotice, useRefreshOnFocus } from "../requests";
import { PreparationStatus } from "./Readiness";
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
          <Avatar accountId={studentId} />
          <PreparationStatus profile={query.data} editable={false} />
          <p>
            <Link
              to={`/coach/students/${studentId}/progress?relationshipId=${query.data.relationshipId}`}
            >
              进度比较
            </Link>
          </p>
          {query.data.relationshipId && (
            <OpenConversation relationshipId={query.data.relationshipId} />
          )}
          <p>
            <Link
              to={`/coach/students/${studentId}/plans?relationshipId=${query.data.relationshipId}`}
            >
              查看或制定计划
            </Link>
            {" · "}
            <Link
              to={`/coach/students/${studentId}/photos?relationshipId=${query.data.relationshipId}`}
            >
              进度照片
            </Link>
            {" · "}
            <Link
              to={`/coach/students/${studentId}/workouts?relationshipId=${query.data.relationshipId}`}
            >
              实际训练历史
            </Link>
            {" · "}
            <Link
              to={`/coach/students/${studentId}/nutrition?relationshipId=${query.data.relationshipId}`}
            >
              实际饮食汇总
            </Link>
          </p>
          <p>
            <Link
              to={`/coach/students/${studentId}/body${relationshipId ? `?relationshipId=${relationshipId}` : ""}`}
            >
              查看身体测量与阶段目标
            </Link>
          </p>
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
        </>
      )}
    </section>
  );
}
