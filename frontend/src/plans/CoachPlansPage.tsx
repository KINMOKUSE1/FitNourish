import "./schedule.css";
import { LearnerNav, type DeskFilters } from "../Frame";
import { Initial } from "../Studio";
import { Plus, NotebookTabs, X, LockKeyhole } from "lucide-react";
import { draftsQuery, profileQuery } from "../private-queries";
import { useRef, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  Link,
  useLoaderData,
  useOutletContext,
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
import { PlanSchedule } from "./PlanSchedule";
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
  const { planView } = useOutletContext<DeskFilters>();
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
    getFieldState,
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
  const dialog = useRef<HTMLDialogElement>(null);
  function defaultName(value: typeof kind, date: string) {
    const type = value === "training" ? "训练" : "营养";
    return weekStart(date) === weekStart(businessToday())
      ? "本周" + type
      : date.slice(5).replace("-", "/") + " 起 · " + type;
  }
  function switchKind(next: typeof kind) {
    if (!getFieldState("name").isDirty)
      setValue(
        "name",
        defaultName(next, getValues("startsOn") || businessToday()),
      );
    setKind(next);
  }
  function openCreate(next = kind) {
    const selected =
      planView &&
      planView.relationshipId === query.data?.pages[0].relationshipId
        ? planView.day
        : businessToday();
    if (
      !getFieldState("startsOn").isDirty &&
      !getFieldState("endsOn").isDirty
    ) {
      setValue("startsOn", selected);
      setValue("endsOn", addDays(weekStart(selected), 6));
    }
    switchKind(next);
    dialog.current?.showModal();
  }
  const accessError = [error, query.error, profile.error].find(isAccessFailure);
  const hidden = !!accessError;
  const studentName =
    (!hidden && !profile.error && profile.data?.basic.displayName) || "学员";

  return (
    <section className="fn-page fn-plans">
      <header className="fn-heading">
        <div className="fn-line">
          <Initial name={studentName} />
          <h1 aria-label="学员计划" title={studentName}>
            {studentName}
          </h1>
        </div>
        <LearnerNav student={studentId} relation={relationshipId} />
        {!hidden && query.data && (
          <div className="fn-line">
            <Link className="fn-secondary" to="/coach/templates">
              <NotebookTabs />
              私人训练模板
            </Link>
            <Button onClick={() => openCreate()}>
              <Plus />
              新建计划
            </Button>
          </div>
        )}
      </header>

      <ErrorNotice
        error={hidden ? accessError : (query.error ?? profile.error)}
      />
      {query.isPending && <p role="status">正在载入计划…</p>}
      {!hidden && query.data && (
        <>
          <PlanSchedule
            studentId={studentId}
            relationshipId={query.data.pages[0].relationshipId}
            drafts={query.data.pages.flatMap((p) => p.items)}
            refreshDrafts={query.refetch}
            hasMore={query.hasNextPage}
            loadingMore={query.isFetchingNextPage}
            more={() => void query.fetchNextPage()}
            create={openCreate}
          />
          <dialog
            ref={dialog}
            aria-label="新建计划"
            className="fn-dialog"
            onClose={() => setError(undefined)}
            onCancel={(e) => {
              if (isSubmitting) e.preventDefault();
            }}
          >
            <header className="fn-heading">
              <h2>为{studentName}新建计划</h2>
              <button
                aria-label="关闭"
                className="fn-link"
                disabled={isSubmitting}
                onClick={() => dialog.current?.close()}
              >
                <X />
              </button>
            </header>
            <ErrorNotice error={error} />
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
              <fieldset disabled={isSubmitting} className="fn-form">
                <div className="field">
                  <label htmlFor="new-plan-kind">计划类别</label>
                  <select
                    id="new-plan-kind"
                    value={kind}
                    onChange={(e) => switchKind(e.target.value as typeof kind)}
                  >
                    <option value="training">训练计划</option>
                    <option value="nutrition">营养计划</option>
                  </select>
                </div>
                <Input
                  id="new-draft-name"
                  label="计划名称"
                  required
                  maxLength={200}
                  {...register("name")}
                />
                <div className="fn-dates">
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
                </div>
                <small className="fn-label">
                  <LockKeyhole />
                  确认交付后，学员才能看到安排。
                </small>
                {errors.name && <p role="alert">请填写计划名称。</p>}
                <Button>
                  {kind === "training" ? "创建训练草稿" : "创建营养草稿"}
                </Button>
              </fieldset>
            </form>
          </dialog>
        </>
      )}
    </section>
  );
}
