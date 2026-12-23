import { draftsQuery, profileQuery } from "../private-queries";
import { useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  Link,
  useLoaderData,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, type Identity } from "../api";
import { Button, Input } from "../ui";
import {
  checked,
  ErrorNotice,
  isAccessFailure,
  useRefreshOnFocus,
  useRequestKey,
} from "../requests";
import { addDays, businessToday, weekStart } from "./types";
import { Calendar, VersionList } from "./Calendar";
const schema = z.object({
  name: z.string().trim().min(1).max(200),
  startsOn: z.string(),
  endsOn: z.string(),
});
export function CoachPlansPage() {
  const me = useLoaderData<Identity>();
  const { studentId = "" } = useParams();
  const [params] = useSearchParams();
  const relationshipId = params.get("relationshipId") ?? undefined;
  return (
    <CoachPlans
      key={`${me.id}:${studentId}:${relationshipId}`}
      studentId={studentId}
      relationshipId={relationshipId}
    />
  );
}
function CoachPlans({
  studentId,
  relationshipId,
}: {
  studentId: string;
  relationshipId?: string;
}) {
  const me = useLoaderData<Identity>();
  const navigate = useNavigate();
  const key = useRequestKey();
  const [kind, setKind] = useState<"training" | "nutrition">("training");
  const [error, setError] = useState<unknown>();
  const query = useInfiniteQuery({
    ...draftsQuery(me.id, studentId, relationshipId),
    refetchOnMount: false,
  });
  const profile = useQuery({
    ...profileQuery(me.id, studentId, relationshipId),
    refetchOnMount: false,
  });
  useRefreshOnFocus(query.refetch);
  useRefreshOnFocus(profile.refetch);
  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    formState: { isSubmitting, errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      name: "本周训练",
      startsOn: businessToday(),
      endsOn: addDays(weekStart(businessToday()), 6),
    },
  });
  const hidden = isAccessFailure(error ?? query.error ?? profile.error);
  return (
    <section className="card home plan-overview">
      <h1>学员计划</h1>
      <p>
        <Link to="/coach/relationships">返回学员名单</Link> ·{" "}
        <Link
          to={`/coach/students/${studentId}/profile${relationshipId ? `?relationshipId=${relationshipId}` : ""}`}
        >
          查看学员档案
        </Link>{" "}
        · <Link to="/coach/templates">私人训练模板</Link>
      </p>
      <ErrorNotice error={error ?? query.error ?? profile.error} />
      {!hidden && query.data && (
        <>
          <h2>{profile.data?.basic.displayName ?? "学员"}的计划</h2>
          <p>
            训练与营养分别交付。草稿不向学员开放，只有明确确认后才进入学员日历。
          </p>
          <form
            onSubmit={handleSubmit(async (values) => {
              setError(undefined);
              try {
                const common = {
                  ...values,
                  startsOn: values.startsOn || null,
                  endsOn: values.endsOn || null,
                  relationshipId: query.data.pages[0].relationshipId,
                };
                const body =
                  kind === "training"
                    ? { ...common, kind, content: { sessions: [] } }
                    : { ...common, kind, content: { days: [] } };
                const draft = checked(
                  await api.POST("/api/v1/students/{studentId}/drafts", {
                    params: {
                      path: { studentId },
                      header: { "X-FitNourish-Request": "web" },
                    },
                    headers: { "Idempotency-Key": key.keyFor(body) },
                    body,
                  }),
                );
                navigate(`/coach/drafts/${draft.id}`);
              } catch (reason) {
                setError(reason);
              }
            })}
          >
            <fieldset disabled={isSubmitting} className="step-fields">
              <legend>新建计划草稿</legend>
              <label htmlFor="new-plan-kind">计划类别</label>
              <select
                id="new-plan-kind"
                value={kind}
                onChange={(e) => {
                  const next = e.target.value as "training" | "nutrition";
                  if (
                    getValues("name") ===
                    (kind === "training" ? "本周训练" : "本周营养")
                  )
                    setValue(
                      "name",
                      next === "training" ? "本周训练" : "本周营养",
                    );
                  setKind(next);
                }}
              >
                <option value="training">训练计划</option>
                <option value="nutrition">营养计划</option>
              </select>
              <Input
                id="new-draft-name"
                label="计划名称"
                required
                maxLength={200}
                {...register("name")}
              />
              <Input
                id="new-draft-start"
                label="计划开始日期"
                type="date"
                {...register("startsOn")}
              />
              <Input
                id="new-draft-end"
                label="计划结束日期"
                type="date"
                {...register("endsOn")}
              />
              {errors.name && <p role="alert">请填写计划名称。</p>}
              <Button>
                {kind === "training" ? "创建训练草稿" : "创建营养草稿"}
              </Button>
            </fieldset>
          </form>
          <h2>计划草稿与已交付来源</h2>
          {query.data.pages.every((p) => p.items.length === 0) && (
            <p>暂无草稿。</p>
          )}
          {query.data.pages
            .flatMap((p) => p.items)
            .map((draft) => (
              <p key={draft.id}>
                <Link to={`/coach/drafts/${draft.id}`}>
                  {draft.name} ·{" "}
                  {draft.publishedVersionId ? "已交付" : "未交付草稿"} · 修订{" "}
                  {draft.revision}
                </Link>
              </p>
            ))}
          {query.hasNextPage && (
            <Button
              disabled={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              更多草稿
            </Button>
          )}
          <Calendar
            studentId={studentId}
            relationshipId={query.data.pages[0].relationshipId}
          />
          <VersionList
            studentId={studentId}
            relationshipId={query.data.pages[0].relationshipId}
          />
        </>
      )}
    </section>
  );
}
