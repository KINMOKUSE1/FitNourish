import { openConversation } from "../messages/actions";
import { conversationReturn } from "./message-display";
import { saveMeal } from "../meals/mutations";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Link,
  useBlocker,
  useLoaderData,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router";
import { Accordion } from "radix-ui";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Coffee,
  MessageCircle,
  Moon,
  MoreHorizontal,
  Pencil,
  Plus,
  Sun,
  Sunrise,
  Trash2,
  Utensils,
} from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Skeleton } from "../../preview/ui/skeleton";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "../../preview/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../../preview/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../../preview/ui/dropdown-menu";
import { api, type Identity } from "../api";
import {
  checked,
  ApiFailure,
  ErrorNotice,
  isAccessFailure,
  useRefreshOnFocus,
  useRequestKey,
} from "../requests";
import { addDays, businessToday } from "../plans/types";
import { foodStates } from "../plans/nutrition-types";
import { nutritionDayQuery } from "../meals/queries";
import type {
  MealEditorState,
  MealRecord,
  MealSlot,
  RecordingDay,
} from "../meals/types";
import { NutritionSummary, nutrientNumber } from "./NutritionSummary";
import { LibraryPicture } from "./LibraryPicture";
import { StudentMealEditor } from "./StudentMealEditor";
type DestructiveAction =
  | { kind: "delete"; record: MealRecord }
  | { kind: "not-eaten"; slot: MealSlot };
const mealIcon = (name: string) =>
  name.includes("早") ? (
    <Sunrise size={21} />
  ) : name.includes("午") ? (
    <Sun size={21} />
  ) : name.includes("晚") ? (
    <Moon size={21} />
  ) : (
    <Coffee size={21} />
  );
export function StudentNutrition() {
  const me = useLoaderData<Identity>(),
    [params] = useSearchParams();
  const day = params.get("day") ?? businessToday();
  return <Diary key={`${me.id}:${day}`} me={me} day={day} />;
}
function Diary({ me, day }: { me: Identity; day: string }) {
  const cache = useQueryClient(),
    navigate = useNavigate(),
    { hash } = useLocation(),
    [params, setParams] = useSearchParams();
  const options = nutritionDayQuery(me.id, me.id, day);
  const query = useQuery({
    ...options,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });
  const data = !isAccessFailure(query.error) ? query.data : undefined;
  const [editor, setEditor] = useState<MealEditorState>(),
    [editorDirty, setEditorDirty] = useState(false),
    [saving, setSaving] = useState(false),
    [reloading, setReloading] = useState(false);
  const [operation, setOperation] = useState(false),
    lock = useRef(false),
    [error, setError] = useState<unknown>(),
    [notice, setNotice] = useState("");
  const [discard, setDiscard] = useState<"close" | "reload">(),
    [action, setAction] = useState<DestructiveAction>();
  const [expanded, setExpanded] = useState<string[]>(() => {
    const first =
      query.data?.plannedMeals.find((m) => !m.record) ??
      query.data?.plannedMeals[0];
    return first ? [first.slot.id] : [];
  });
  const notEatenIds = useRef(new Map<string, string>()),
    requestKey = useRequestKey();
  const future = day > businessToday(),
    busy = saving || operation || reloading;
  const writeBlocked = busy || query.isFetching || !!query.error;
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      editorDirty &&
      !["/login", "/password"].includes(nextLocation.pathname) &&
      (currentLocation.pathname !== nextLocation.pathname ||
        currentLocation.search !== nextLocation.search),
  );
  useRefreshOnFocus(query.refetch, !busy && !editorDirty);
  useEffect(() => {
    if (!editorDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [editorDirty]);
  const [expandedHash, setExpandedHash] = useState("");
  const linkedMeal =
    data && hash.startsWith("#meal-")
      ? data.plannedMeals.find(
          (m) => m.slot.id === hash.slice(6) || m.record?.id === hash.slice(6),
        )
      : undefined;
  const linkedRecord =
    data && hash.startsWith("#meal-")
      ? data.additionalRecords.find((m) => m.id === hash.slice(6))
      : undefined;
  const linkedKey = linkedMeal?.slot.id ?? linkedRecord?.id;
  if (linkedKey && expandedHash !== hash) {
    setExpandedHash(hash);
    setExpanded((prev) =>
      prev.includes(linkedKey) ? prev : [...prev, linkedKey],
    );
  }
  useEffect(() => {
    if (!linkedKey) return;
    const frame = requestAnimationFrame(() =>
      document
        .getElementById(`meal-${linkedMeal?.record?.id ?? linkedKey}`)
        ?.scrollIntoView({ block: "start" }),
    );
    return () => cancelAnimationFrame(frame);
  }, [linkedKey, linkedMeal?.record?.id]);
  const feedbackId = params.get("feedbackMeal");
  const requested =
    data && feedbackId
      ? [
          ...data.plannedMeals.flatMap((m) => (m.record ? [m.record] : [])),
          ...data.additionalRecords,
        ].find((m) => m.id === feedbackId && m.canDiscuss)
      : undefined;
  const feedback = useQuery({
    queryKey: ["record-discussion", me.id, "meal", feedbackId],
    enabled: !!requested,
    retry: false,
    queryFn: () => openConversation({ mealLogId: feedbackId! }),
  });
  useEffect(() => {
    if (requested && feedback.data)
      navigate(
        `/student/conversations/${feedback.data.id}?kind=feedback&source=meal${params.get("from") === "calendar" ? "&context=calendar" : ""}`,
        { replace: true },
      );
  }, [requested, feedback.data, navigate, params]);
  const invalidate = () => {
    for (const key of ["calendar", "meals", "progress"])
      void cache.invalidateQueries({ queryKey: [key, me.id] });
  };
  const latest = editor?.slot
    ? (data?.plannedMeals.find((m) => m.slot.id === editor.slot?.slot.id)
        ?.revision ?? -1)
    : editor?.record
      ? (data?.additionalRecords.find((m) => m.id === editor.record?.id)
          ?.revision ?? -1)
      : 0;
  const showEditor = (state: MealEditorState) => {
    if (writeBlocked) return;
    setError(undefined);
    setNotice("");
    setEditorDirty(false);
    setEditor(state);
  };
  const replaceEditor = async () => {
    if (reloading) return;
    setReloading(true);
    try {
      const current = editor;
      const result = await query.refetch();
      if (!result.data || result.error) return;
      if (current?.slot) {
        const slot = result.data.plannedMeals.find(
          (m) => m.slot.id === current.slot!.slot.id,
        );
        if (slot) {
          setEditorDirty(false);
          setEditor({ slot, record: slot.record ?? undefined });
        } else {
          setEditor(undefined);
          setEditorDirty(false);
          setNotice("这份餐次安排已更新，请从当天列表重新打开。");
        }
      } else if (current?.record) {
        const record = result.data.additionalRecords.find(
          (m) => m.id === current.record!.id,
        );
        setEditorDirty(false);
        setEditor(record ? { record } : undefined);
        if (!record) setNotice("这条记录已删除，当前列表已更新。");
      }
    } finally {
      setReloading(false);
    }
  };
  const closeEditor = () => {
    if (busy) return;
    if (editorDirty) setDiscard("close");
    else setEditor(undefined);
  };
  const mutate = async (task: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setOperation(true);
    setError(undefined);
    try {
      await task();
      requestKey.resetKey();
      await query.refetch();
      invalidate();
    } catch (reason) {
      setError(reason);
      if (
        reason instanceof ApiFailure &&
        ["REVISION_CONFLICT", "DAY_CHANGED", "MEAL_ALREADY_EXISTS"].includes(
          reason.code,
        )
      ) {
        await query.refetch();
        setAction(undefined);
        setNotice("这餐刚有更新，请核对最新记录后再操作。");
        setError(undefined);
      }
    } finally {
      lock.current = false;
      setOperation(false);
    }
  };
  const markNotEaten = (slot: MealSlot) =>
    void mutate(async () => {
      const id =
        slot.recordId ??
        notEatenIds.current.get(slot.slot.id) ??
        crypto.randomUUID();
      notEatenIds.current.set(slot.slot.id, id);
      const body = {
        revision: slot.revision,
        mealSlotId: slot.slot.id,
        eatenOn: day,
        name: slot.slot.name,
        status: "not_eaten" as const,
        items: [],
      };
      await saveMeal(id, body, requestKey.keyFor({ id, ...body }));
      setAction(undefined);
      setNotice(`${slot.slot.name}已记为未进食`);
    });
  const remove = (record: MealRecord) =>
    void mutate(async () => {
      checked(
        await api.DELETE("/api/v1/meals/{mealId}", {
          params: {
            path: { mealId: record.id },
            query: { revision: record.revision },
            header: {
              "X-FitNourish-Request": "web",
              "Idempotency-Key": requestKey.keyFor({
                action: "delete",
                id: record.id,
                revision: record.revision,
              }),
            },
          },
        }),
      );
      setAction(undefined);
      setNotice(`${record.name}的误录已删除`);
    });
  const comments = (record: MealRecord) =>
    void mutate(async () => {
      const row = await openConversation({ mealLogId: record.id });
      navigate(
        `/student/conversations/${row.id}?kind=feedback&source=meal${params.get("from") === "calendar" ? "&context=calendar" : ""}`,
      );
    });
  const chooseDay = (next: string) => {
    if (!busy)
      setParams({
        day: next,
        ...(params.get("from") === "calendar" ? { from: "calendar" } : {}),
      });
  };
  const recorded = data
    ? data.plannedMeals.filter((m) => !!m.record).length +
      data.additionalRecords.length
    : 0;
  return (
    <div className="student-diary">
      <div className="student-diary-heading">
        <Button variant="ghost" size="icon" asChild>
          <Link
            aria-label={
              conversationReturn(params)
                ? "返回评论"
                : params.get("from") === "calendar"
                  ? "返回日历"
                  : "返回今日"
            }
            to={
              conversationReturn(params) ??
              `${params.get("from") === "calendar" ? "/student/calendar" : "/student"}?day=${day}`
            }
          >
            <ArrowLeft size={21} />
          </Link>
        </Button>
        <h1>饮食日志</h1>
        {day !== businessToday() && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => chooseDay(businessToday())}
          >
            今天
          </Button>
        )}
        <Link
          to={`/student/meals?day=${day}`}
          className="student-diary-history"
        >
          历史记录
        </Link>
      </div>
      <div className="student-diary-date">
        <Button
          variant="ghost"
          size="icon"
          aria-label="前一天"
          onClick={() => chooseDay(addDays(day, -1))}
        >
          <ChevronLeft size={19} />
        </Button>
        <label>
          <CalendarDays size={17} />
          <span>
            {Number(day.slice(5, 7))}月{Number(day.slice(8))}日{" "}
            <small>
              {new Intl.DateTimeFormat("zh-CN", {
                weekday: "short",
                timeZone: "Asia/Shanghai",
              }).format(new Date(day + "T12:00:00+08:00"))}
            </small>
          </span>
          <input
            aria-label="选择饮食日期"
            type="date"
            value={day}
            onChange={(e) => {
              if (e.target.value) chooseDay(e.target.value);
            }}
          />
        </label>
        <Button
          variant="ghost"
          size="icon"
          aria-label="后一天"
          onClick={() => chooseDay(addDays(day, 1))}
        >
          <ChevronRight size={19} />
        </Button>
      </div>
      <ErrorNotice error={query.error ?? error ?? feedback.error} />
      {(query.error || feedback.error) && (
        <Button
          variant="outline"
          onClick={() => {
            void query.refetch();
            if (feedback.error) void feedback.refetch();
          }}
        >
          重新加载
        </Button>
      )}
      {notice && (
        <p role="status" className="student-save-notice">
          {notice}
        </p>
      )}
      {query.isPending && (
        <>
          <Skeleton className="h-48 rounded-2xl" />
          <Skeleton className="mt-4 h-36 rounded-2xl" />
        </>
      )}
      {data && (
        <>
          <section
            className="student-nutrition-card student-diary-summary"
            aria-label="当日摄入"
          >
            <NutritionSummary actual={data.actual} targets={data.targets} />
            <div className="student-diary-summary-footer">
              <span>
                {future
                  ? "未来安排"
                  : data.confirmed
                    ? "当日餐次已确认齐全"
                    : `已记录 ${recorded} 餐`}
              </span>
              {data.confirmed ? (
                <CheckCheck size={17} />
              ) : !data.targets ? (
                <span>暂无每日目标</span>
              ) : null}
            </div>
          </section>
          <div className="student-section-line student-diary-meals-heading">
            <h2>餐次</h2>
            {!future && (
              <Button
                variant="ghost"
                size="sm"
                disabled={writeBlocked}
                onClick={() => showEditor({})}
              >
                <Plus size={17} />
                记加餐
              </Button>
            )}
          </div>
          <Accordion.Root
            type="multiple"
            value={expanded}
            onValueChange={setExpanded}
            className="student-diary-meals"
          >
            {data.plannedMeals.map((slot) => (
              <MealSection
                key={slot.slot.id}
                value={slot.slot.id}
                slot={slot}
                record={slot.record ?? undefined}
                future={future}
                busy={writeBlocked}
                onEdit={() =>
                  showEditor({ slot, record: slot.record ?? undefined })
                }
                onNotEaten={() =>
                  slot.record?.status === "recorded"
                    ? setAction({ kind: "not-eaten", slot })
                    : markNotEaten(slot)
                }
                onDelete={(record) => setAction({ kind: "delete", record })}
                onComments={comments}
              />
            ))}
            {data.additionalRecords.map((record) => (
              <MealSection
                key={record.id}
                value={record.id}
                record={record}
                future={future}
                busy={writeBlocked}
                onEdit={() => showEditor({ record })}
                onDelete={(record) => setAction({ kind: "delete", record })}
                onComments={comments}
              />
            ))}
          </Accordion.Root>
          {!data.plannedMeals.length && !data.additionalRecords.length && (
            <div className="student-diary-empty">
              <Utensils size={30} />
              <h2>{future ? "这天还没有餐次安排" : "从记下一餐开始"}</h2>
              <p>
                {future
                  ? "其他日期的安排可以在日历里查看。"
                  : "无论有没有餐单，都可以记录实际吃下的食物。"}
              </p>
              {!future && (
                <Button
                  className="student-primary"
                  onClick={() => showEditor({})}
                >
                  <Plus size={18} />
                  记录一餐
                </Button>
              )}
            </div>
          )}
          {!future && data.plannedMeals.length > 0 && (
            <div
              className={
                "student-diary-confirm " + (data.confirmed ? "confirmed" : "")
              }
            >
              <div>
                {data.confirmed ? (
                  <CheckCheck size={22} />
                ) : (
                  <Utensils size={22} />
                )}
                <div>
                  <strong>
                    {data.confirmed
                      ? "这一天已经记全了"
                      : data.canConfirm
                        ? "餐次都已记录"
                        : `还有 ${data.missingMealIds.length} 餐未记录`}
                  </strong>
                  <span>
                    {data.confirmed
                      ? "可以继续查看当天记录"
                      : data.canConfirm
                        ? "核对后确认这一天已经记全"
                        : "吃完后再补上就好"}
                  </span>
                </div>
              </div>
              {!data.confirmed && data.canConfirm && (
                <Button
                  variant="outline"
                  disabled={writeBlocked}
                  onClick={() =>
                    void mutate(async () => {
                      const current =
                        cache.getQueryData<RecordingDay>(options.queryKey) ??
                        data;
                      const result = checked(
                        await api.PUT(
                          "/api/v1/me/nutrition-days/{day}/confirmation",
                          {
                            params: {
                              path: { day },
                              header: { "X-FitNourish-Request": "web" },
                            },
                            body: { basis: current.basis },
                          },
                        ),
                      );
                      cache.setQueryData(options.queryKey, result);
                      setNotice("当日饮食已确认齐全");
                    })
                  }
                >
                  {operation ? "正在确认…" : "确认当日已记全"}
                  <Check size={17} />
                </Button>
              )}
            </div>
          )}
        </>
      )}
      <Sheet
        open={!!editor}
        onOpenChange={(open) => {
          if (!open) closeEditor();
        }}
      >
        <SheetContent
          side="bottom"
          className="student-sheet student-meal-sheet h-[min(960px,94dvh)] gap-0 rounded-t-3xl"
        >
          <SheetHeader>
            <SheetTitle>
              {editor?.record?.status === "recorded" ? "修改" : "记录"}
              {editor?.slot?.slot.name ?? editor?.record?.name ?? "加餐"}
            </SheetTitle>
            <SheetDescription>{day} · 实际吃下的食物与份量</SheetDescription>
          </SheetHeader>
          {editor && (
            <StudentMealEditor
              key={`${editor.slot?.slot.id ?? editor.record?.id ?? "new"}:${editor.record?.revision ?? editor.slot?.revision ?? 0}`}
              initial={editor}
              disabled={reloading}
              syncError={query.error}
              day={day}
              latestRevision={latest}
              onDirtyChange={setEditorDirty}
              onBusyChange={setSaving}
              onRefresh={query.refetch}
              onReload={() =>
                editorDirty ? setDiscard("reload") : void replaceEditor()
              }
              onSaved={async (record) => {
                setEditorDirty(false);
                await query.refetch();
                setEditor(undefined);
                setNotice(`${record.name}已保存`);
                setExpanded((prev) =>
                  prev.includes(record.mealSlotId ?? record.id)
                    ? prev
                    : [...prev, record.mealSlotId ?? record.id],
                );
                invalidate();
              }}
            />
          )}
        </SheetContent>
      </Sheet>
      <Dialog
        open={!!discard}
        onOpenChange={(open) => {
          if (!open) setDiscard(undefined);
        }}
      >
        <DialogContent className="student-dialog">
          <DialogHeader>
            <DialogTitle>
              {discard === "reload"
                ? "载入最新记录？"
                : "放弃这餐未保存的修改？"}
            </DialogTitle>
            <DialogDescription>
              {discard === "reload"
                ? "这会用已保存的数据替换当前输入。"
                : "已保存的记录会保留。"}
            </DialogDescription>
          </DialogHeader>
          <Button
            className="student-primary"
            onClick={() => setDiscard(undefined)}
          >
            继续编辑
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              const task = discard;
              setDiscard(undefined);
              if (task === "reload") void replaceEditor();
              else {
                setEditorDirty(false);
                setEditor(undefined);
              }
            }}
          >
            {discard === "reload" ? "载入最新记录" : "放弃修改"}
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog
        open={blocker.state === "blocked"}
        onOpenChange={(open) => {
          if (!open && blocker.state === "blocked") blocker.reset();
        }}
      >
        <DialogContent className="student-dialog">
          <DialogHeader>
            <DialogTitle>这餐还有修改没有保存</DialogTitle>
            <DialogDescription>
              继续编辑，或放弃本次修改后离开。
            </DialogDescription>
          </DialogHeader>
          <Button
            className="student-primary"
            onClick={() => {
              if (blocker.state === "blocked") blocker.reset();
            }}
          >
            继续编辑
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              if (blocker.state === "blocked") blocker.proceed();
            }}
          >
            放弃修改并离开
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!action}
        onOpenChange={(open) => {
          if (!open && !busy) setAction(undefined);
        }}
      >
        <DialogContent className="student-dialog">
          <DialogHeader>
            <DialogTitle>
              {action?.kind === "delete"
                ? `删除${action.record.name}这次误录？`
                : `这餐没有进食？`}
            </DialogTitle>
            <DialogDescription>
              {action?.kind === "delete"
                ? "这次摄入会从当天汇总移除。"
                : "当前已记录的食物会清除，本餐记为未进食。"}
            </DialogDescription>
          </DialogHeader>
          <ErrorNotice error={error} />
          <Button
            variant={action?.kind === "delete" ? "destructive" : "default"}
            disabled={busy}
            onClick={() => {
              if (action?.kind === "delete") remove(action.record);
              else if (action) markNotEaten(action.slot);
            }}
          >
            {busy
              ? "正在保存…"
              : action?.kind === "delete"
                ? "删除误录"
                : "确认未进食"}
          </Button>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => setAction(undefined)}
          >
            保留当前记录
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
function MealSection({
  value,
  slot,
  record,
  future,
  busy,
  onEdit,
  onNotEaten,
  onDelete,
  onComments,
}: {
  value: string;
  slot?: MealSlot;
  record?: MealRecord;
  future: boolean;
  busy: boolean;
  onEdit: () => void;
  onNotEaten?: () => void;
  onDelete: (record: MealRecord) => void;
  onComments: (record: MealRecord) => void;
}) {
  const name = slot?.slot.name ?? record!.name,
    icon = mealIcon(name),
    items =
      record?.status === "recorded"
        ? record.items
        : !record
          ? slot?.slot.items
          : [];
  return (
    <Accordion.Item
      value={value}
      id={`meal-${record?.id ?? slot!.slot.id}`}
      className="student-diary-meal"
    >
      <div className="student-diary-meal-heading">
        <Accordion.Header className="min-w-0 flex-1">
          <Accordion.Trigger className="student-diary-meal-trigger">
            <span className={"student-meal-icon " + (record ? "recorded" : "")}>
              {icon}
            </span>
            <span>
              <strong>{name}</strong>
              <small>
                {record?.status === "not_eaten"
                  ? "未进食"
                  : record
                    ? `${nutrientNumber(record.actual.energyKcal, true)} kcal · 已记录`
                    : future
                      ? `推荐 ${nutrientNumber(slot?.slot.planned.energyKcal, true)} kcal`
                      : "未记录"}
              </small>
            </span>
            <ChevronDown size={17} />
          </Accordion.Trigger>
        </Accordion.Header>
        {!future && (
          <>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={busy}
              aria-label={`${record ? "修改" : "记录"}${name}`}
              onClick={onEdit}
            >
              {record ? <Pencil size={17} /> : <Plus size={21} />}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={busy}
                  aria-label={`${name}更多操作`}
                >
                  <MoreHorizontal size={18} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="student-meal-menu" align="end">
                {slot && record?.status !== "not_eaten" && (
                  <DropdownMenuItem onSelect={onNotEaten}>
                    这餐没吃
                  </DropdownMenuItem>
                )}
                {record && (
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => onDelete(record)}
                  >
                    <Trash2 size={16} />
                    删除误录
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </div>
      <Accordion.Content className="student-diary-meal-body">
        <div className="student-diary-meal-inner">
          {record?.status === "not_eaten" ? (
            <p className="student-meal-muted">
              这餐记为未进食。吃过之后可以重新填写。
            </p>
          ) : (
            <>
              <div className="student-meal-content-label">
                {record ? "实际吃下" : "推荐食物"}
              </div>
              {items?.map((item) => (
                <div className="student-meal-food-row" key={item.id}>
                  <LibraryPicture
                    kind="food"
                    name={item.name}
                    className="student-food-picture"
                  />
                  <div>
                    <strong>{item.name}</strong>
                    <span>
                      {nutrientNumber(item.grams)} g · {foodStates[item.state]}
                    </span>
                  </div>
                  <span>
                    {nutrientNumber(
                      "actual" in item
                        ? item.actual.energyKcal
                        : item.planned.energyKcal,
                      true,
                    )}
                    <small> kcal</small>
                  </span>
                </div>
              ))}
            </>
          )}
          {record && slot && (
            <details className="student-meal-recommendation">
              <summary>
                看看推荐餐单
                <ChevronDown size={14} />
              </summary>
              <p>
                {slot.slot.items
                  .map((item) => `${item.name} ${nutrientNumber(item.grams)}g`)
                  .join(" · ")}
              </p>
              <span>
                推荐合计 {nutrientNumber(slot.slot.planned.energyKcal, true)}{" "}
                kcal
              </span>
            </details>
          )}
          {!future && (
            <div className="student-meal-card-actions">
              {!record && (
                <Button variant="outline" disabled={busy} onClick={onEdit}>
                  记录{name}
                  <Plus size={17} />
                </Button>
              )}
              {record?.canDiscuss && (
                <Button
                  variant="ghost"
                  disabled={busy}
                  onClick={() => onComments(record)}
                >
                  <MessageCircle size={16} />
                  这餐的评论
                </Button>
              )}
            </div>
          )}
        </div>
      </Accordion.Content>
    </Accordion.Item>
  );
}
