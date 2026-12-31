import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "../../preview/ui/select";
import { Plus,Files } from "lucide-react";
import { Button as Action } from "../../preview/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "../../preview/ui/dialog";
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
  const [creating,setCreating]=useState(false);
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
    <section className="card home coach-plans">
      <ErrorNotice error={error ?? query.error ?? profile.error} />
      {!hidden && query.data && (
        <>
          <Dialog open={creating} onOpenChange={setCreating}>
            <div className="plan-title">
              <div>
                <p className="plan-eyebrow">TRAINING & NUTRITION</p>
                <h1>学员计划</h1>
              </div>
              <DialogTrigger asChild>
                <Action>
                  <Plus aria-hidden="true" />
                  新建计划
                </Action>
              </DialogTrigger>
            </div>
            <DialogContent className="desk card plan-create">
              <DialogHeader>
                <DialogTitle>新建计划</DialogTitle>
                <DialogDescription>
                  选择类别与日期，开始编排。
                </DialogDescription>
              </DialogHeader>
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
                <fieldset disabled={isSubmitting} className="form-line">
                  <legend className="sr-only">新建计划草稿</legend>
                  <div className="field">
                    <label htmlFor="new-plan-kind">计划类别</label>
                    <Select
                      value={kind}
                      onValueChange={(value) => {
                        const next = value as "training" | "nutrition";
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
                      <SelectTrigger id="new-plan-kind" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="training">训练计划</SelectItem>
                        <SelectItem value="nutrition">营养计划</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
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
            </DialogContent>
          </Dialog>
          <Calendar onCreate={()=>setCreating(true)}
            studentId={studentId}
            relationshipId={query.data.pages[0].relationshipId}
          />
          <div className="split">
            <section className="panel">
              <h2>计划草稿</h2>
              {query.data.pages.every((p) => p.items.every(draft=>!!draft.publishedVersionId)) && (
                <div className="plan-list-empty"><Files size={20} aria-hidden="true"/><span>尚无草稿</span></div>
              )}
              {query.data.pages
                .flatMap((p) => p.items).filter(draft=>!draft.publishedVersionId)
                .map((draft) => (
                  <div className="draft-row" key={draft.id}>
                    <span className="rounded-md bg-muted px-2 py-1 text-xs">
                      {draft.kind === "training" ? "训练" : "营养"}
                    </span>
                    <Link to={`/coach/drafts/${draft.id}`}>
                      {draft.name}
                      <span className="draft-meta">
                        {draft.publishedVersionId ? "已交付" : "草稿"} · 修订{" "}
                        {draft.revision}
                      </span>
                    </Link>
                  </div>
                ))}
              {query.hasNextPage && (
                <Button
                  disabled={query.isFetchingNextPage}
                  onClick={() => void query.fetchNextPage()}
                >
                  更多草稿
                </Button>
              )}
            </section>{" "}
            <VersionList
              studentId={studentId}
              relationshipId={query.data.pages[0].relationshipId}
            />
          </div>{" "}
        </>
      )}
    </section>
  );
}
