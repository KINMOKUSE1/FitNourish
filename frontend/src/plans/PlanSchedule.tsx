import { useState, useRef, type CSSProperties } from "react";
import { Link, useOutletContext } from "react-router";
import type { DeskFilters } from "../Frame";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  History,
  PenLine,
  Plus,
  Salad,
  X,
  Check,
  TriangleAlert,
  ArrowUpRight,
} from "lucide-react";
import { ErrorNotice, isAccessFailure } from "../requests";
import { useVersions, useCalendar } from "./Calendar";
import {
  addDays,
  businessToday,
  weekStart,
  type Draft,
  type Version,
} from "./types";
import {
  dateRange,
  distance,
  overlapWith,
  statusOf,
  visibleSpan,
  weekday,
  shortDay,
} from "./schedule";
import { ScheduleWeek } from "./ScheduleWeek";
import { AdjustDraft } from "./AdjustDraft";
import type { components } from "../api.generated";
const kinds = { training: "训练", nutrition: "营养" };
type Agenda = components["schemas"]["CalendarView"];
type SelectDraft = (draft: Draft, day?: string) => void;
function PlanRow({
  item,
  days,
  selected,
  today,
  versions,
  inspect,
  go,
  adjust,
  agenda,
}: {
  item: Version | Draft;
  days: string[];
  selected: string;
  today: string;
  versions: Version[];
  inspect: (d: string) => void;
  go: (day: string) => void;
  adjust: SelectDraft;
  agenda?: Agenda;
}) {
  const draft = "revision" in item;
  const start = draft ? item.startsOn : item.effectiveFrom,
    end = draft ? item.endsOn : item.effectiveTo;
  const span = visibleSpan(days[0], start, end);
  const overlaps = draft ? overlapWith(item, versions) : [];
  const count = overlaps.reduce((n, r) => n + distance(r.start, r.end) + 1, 0);
  const entries = draft
    ? ((item.kind === "training"
        ? item.content?.sessions
        : item.content?.days) ?? [])
    : item.kind === "training"
      ? item.workouts
      : item.days;
  const url = draft
    ? "/coach/drafts/" + item.id
    : "/coach/plan-versions/" + item.id;
  const range =
    start && end && visibleSpan(days[0], start, end)
      ? shortDay(start) + " – " + shortDay(end)
      : dateRange(start, end);
  return (
    <div className="pl-row" data-draft={draft}>
      <div className="pl-name">
        <Link
          to={url}
          title={item.name}
          aria-label={
            draft
              ? item.name + " · 未交付草稿 · 修订 " + item.revision
              : undefined
          }
        >
          {item.name}
        </Link>
        <small title={dateRange(start, end, true)}>{range}</small>
      </div>
      <div className="pl-status">
        {draft ? (
          <>
            <span>草稿</span>
            {count > 0 && (
              <button
                className="pl-clash"
                aria-label={"对比并调整重叠 " + count + " 天的草稿"}
                title={overlaps
                  .map((r) => dateRange(r.start, r.end))
                  .join("、")}
                onClick={() => adjust(item)}
              >
                <TriangleAlert />
                重叠 {count} 天
              </button>
            )}
          </>
        ) : (
          <span>{statusOf(item, today)}</span>
        )}
      </div>
      <div
        className="pl-track"
        style={
          {
            "--selected-left": (days.indexOf(selected) * 100) / 14 + "%",
          } as CSSProperties
        }
      >
        {span ? (
          <>
            {days.map((day, i) => {
              if (i < span[0] || i >= span[1]) return null;
              const list = entries.filter((e) => e.day === day);
              const titles = list.map((e) =>
                "title" in e
                  ? e.title || "未命名训练"
                  : (e.meals?.length ?? 0) + " 餐",
              );
              const first = list[0];
              const info =
                titles.join("，") +
                (first &&
                !("title" in first) &&
                first.targets?.energyKcal != null
                  ? " · 目标 " + first.targets.energyKcal + " kcal"
                  : "");
              const collision = overlaps.some(
                (r) => day >= r.start && day <= r.end,
              );
              const logged = agenda?.items.find(
                (a) => a.day === day && a.versionId === item.id,
              );
              const done =
                logged?.kind === "training"
                  ? logged.workouts.length > 0 &&
                    logged.workouts.every((w) =>
                      logged.actual?.some(
                        (a) => a.slotId === w.id && a.status === "completed",
                      ),
                    )
                  : logged?.actual?.confirmed;
              return (
                <button
                  key={day}
                  data-hit={collision}
                  data-active={day === selected && !draft}
                  data-first={i === span[0]}
                  data-last={i === span[1] - 1}
                  className="pl-event"
                  data-kind={item.kind}
                  style={{ gridColumn: i + 1 }}
                  aria-label={
                    day +
                    " " +
                    (draft && first ? "调整草稿 " : "") +
                    (info || "无安排")
                  }
                  disabled={draft && !first}
                  onClick={() => (draft ? adjust(item, day) : inspect(day))}
                >
                  <span>
                    {titles.length > 1
                      ? titles.length + " 次"
                      : titles[0]
                          ?.replace(/(.{2,})训练$/, "$1")
                          .replace(/\s*·\s*/g, "\n")}
                  </span>
                  {done && (
                    <Check
                      aria-label={
                        item.kind === "nutrition" ? "已确认" : "已完成"
                      }
                    />
                  )}
                  {info && (
                    <span role="tooltip">
                      {shortDay(day)} · {info}
                      {done
                        ? item.kind === "nutrition"
                          ? " · 已确认"
                          : " · 已完成"
                        : ""}
                    </span>
                  )}
                </button>
              );
            })}
          </>
        ) : start && end && end >= start ? (
          <button className="fn-link" onClick={() => go(weekStart(start))}>
            定位至草稿日期
            <ChevronRight />
          </button>
        ) : (
          <small>日期待调整</small>
        )}
      </div>
      {draft ? (
        <button className="pl-edit" onClick={() => adjust(item)}>
          <PenLine />
          调整草稿
        </button>
      ) : (
        <Link className="pl-edit" to={url}>
          查看版本
          <ArrowUpRight />
        </Link>
      )}
    </div>
  );
}
type ScheduleProps = {
  studentId: string;
  relationshipId: string;
  drafts: Draft[];
  hasMore: boolean;
  loadingMore: boolean;
  more: () => void;
  create: (kind: Draft["kind"]) => void;
  refreshDrafts: () => Promise<unknown>;
};
export function PlanSchedule({
  studentId,
  relationshipId,
  drafts,
  hasMore,
  loadingMore,
  more,
  create,
  refreshDrafts,
}: ScheduleProps) {
  const today = businessToday();
  const { planView, setPlanView } = useOutletContext<DeskFilters>();
  const view =
    planView?.relationshipId === relationshipId
      ? planView
      : { relationshipId, from: weekStart(today), day: today, week: false };
  const { from, day, week } = view;
  const history = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState<{ id: string; day?: string }>();
  const [notice, setNotice] = useState("");
  const draft = drafts.find((d) => d.id === editing?.id);
  const query = useVersions(studentId, relationshipId);
  const days = Array.from({ length: 14 }, (_, i) => addDays(from, i));
  const calendar = useCalendar(studentId, relationshipId, from, days[13]);
  const denied = [query.error, calendar.error].find(isAccessFailure);
  if (denied) return <ErrorNotice error={denied} />;
  const versions = query.data?.pages.flatMap((p) => p.items) ?? [];
  const inRange = versions
    .filter((v) => visibleSpan(from, v.effectiveFrom, v.effectiveTo))
    .sort((a, b) => a.effectiveFrom!.localeCompare(b.effectiveFrom!));
  const showAxis =
    inRange.length > 0 || drafts.some((d) => !d.publishedVersionId);
  function inspect(day: string) {
    setPlanView({ ...view, day, week: false });
  }
  function go(next: string) {
    setPlanView({
      ...view,
      from: next,
      day: today >= next && today <= addDays(next, 13) ? today : next,
    });
  }
  const adjust: SelectDraft = (draft, day) => {
    setNotice("");
    setEditing({ id: draft.id, day });
  };
  const paging = (
    <div className="plan-pages">
      {query.hasNextPage && (
        <button
          className="fn-link"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          加载更多已交付版本
        </button>
      )}
      {hasMore && (
        <button className="fn-link" disabled={loadingMore} onClick={more}>
          加载更多草稿与原稿
        </button>
      )}
    </div>
  );

  return (
    <>
      <section className="plan-board" aria-label="计划排期">
        <header className="fn-week-head">
          <h2>计划排期</h2>
          <div className="fn-arrows">
            <button
              className="fn-link"
              aria-label="上一周"
              onClick={() => go(addDays(from, -7))}
            >
              <ChevronLeft />
            </button>
            <label>
              <CalendarDays />
              {dateRange(from, days[13], true)}
              <input
                type="date"
                aria-label="查看周起始日期"
                min="1900-01-01"
                max="9999-12-18"
                value={from}
                onChange={(e) => {
                  if (e.target.value && e.target.validity.valid)
                    go(e.target.value);
                }}
              />
            </label>
            <button
              className="fn-link"
              aria-label="下一周"
              onClick={() => go(addDays(from, 7))}
            >
              <ChevronRight />
            </button>
            <button
              className="fn-secondary"
              aria-label="回到本周"
              onClick={() => go(weekStart(today))}
            >
              本周
            </button>
          </div>
          <div className="axis-key">
            <i />
            已交付
            <i />
            草稿
            <i />
            日期重叠
          </div>
          <button
            className="fn-link"
            onClick={() => history.current?.showModal()}
          >
            <History />
            交付记录
          </button>
        </header>
        <ErrorNotice error={query.error} />
        {query.error && (
          <button className="fn-link" onClick={() => void query.refetch()}>
            重试加载版本
          </button>
        )}
        {query.isPending && <p role="status">正在载入版本…</p>}

        {notice && (
          <div className="pl-notice" role="status">
            <Check />
            {notice}
            <button
              className="fn-link"
              aria-label="关闭提示"
              onClick={() => setNotice("")}
            >
              <X />
            </button>
          </div>
        )}
        {showAxis && (
          <div className="pl-axis">
            <span>计划名称</span>
            <span>状态</span>
            <div>
              {days.map((d) => (
                <button
                  key={d}
                  aria-label={"查看 " + d + " 安排"}
                  aria-current={d === today ? "date" : undefined}
                  aria-pressed={day === d}
                  onClick={() => inspect(d)}
                >
                  <small>{weekday(d)}</small>
                  <b>
                    {d === days[0] || d.endsWith("-01")
                      ? shortDay(d)
                      : Number(d.slice(-2))}
                  </b>
                </button>
              ))}
            </div>
          </div>
        )}
        {(Object.keys(kinds) as (keyof typeof kinds)[]).map((kind) => {
          const list = [
            ...inRange.filter((v) => v.kind === kind),
            ...drafts.filter((d) => d.kind === kind && !d.publishedVersionId),
          ];
          return (
            <section
              key={kind}
              className="pl-lane"
              aria-label={kinds[kind] + "计划"}
            >
              <h3>
                {kind === "training" ? <Dumbbell /> : <Salad />}
                {kinds[kind]}
              </h3>
              <div>
                {list.map((item) => (
                  <PlanRow
                    key={item.id}
                    {...{
                      item,
                      days,
                      selected: day,
                      today,
                      versions,
                      inspect,
                      go,
                      adjust,
                      agenda: calendar.error ? undefined : calendar.data,
                    }}
                  />
                ))}
                {!list.length && !query.isPending && !query.error && (
                  <div className="plan-blank">
                    <span>
                      {query.hasNextPage || hasMore
                        ? "已载入记录中暂无排期"
                        : "这两周暂无排期"}
                    </span>
                    <button className="fn-link" onClick={() => create(kind)}>
                      <Plus />
                      新建{kinds[kind]}计划
                    </button>
                  </div>
                )}
              </div>
            </section>
          );
        })}
        {(query.hasNextPage || hasMore) && (
          <div className="plan-partial">
            仅显示已载入的计划和重叠日期{paging}
          </div>
        )}
      </section>
      <dialog
        className="fn-dialog plan-history"
        ref={history}
        aria-label="交付记录"
      >
        <header className="fn-heading">
          <h2>交付记录</h2>
          <button
            className="fn-link"
            aria-label="关闭"
            onClick={() => history.current?.close()}
          >
            <X />
          </button>
        </header>
        <ErrorNotice error={query.error} />
        {!versions.length && !query.isPending && !query.error && (
          <p>暂无已交付版本</p>
        )}
        {versions.map((v) => (
          <div className="plan-archive" key={v.id}>
            <span>{kinds[v.kind]}</span>
            <Link to={"/coach/plan-versions/" + v.id}>
              {v.name}
              <small>{dateRange(v.start, v.end, true)}</small>
            </Link>
            <span>
              {statusOf(v, today)}
              <small>
                {new Date(v.publishedAt).toLocaleDateString("zh-CN", {
                  timeZone: "Asia/Shanghai",
                })}{" "}
                交付
              </small>
            </span>
            <Link to={"/coach/plan-versions/" + v.id}>查看版本</Link>
          </div>
        ))}
        {drafts.some((d) => d.publishedVersionId) && (
          <details>
            <summary>查看已交付的原稿</summary>
            {drafts
              .filter((d) => d.publishedVersionId)
              .map((d) => (
                <Link key={d.id} to={"/coach/drafts/" + d.id}>
                  {kinds[d.kind]} · {d.name} · 修订 {d.revision}
                </Link>
              ))}
          </details>
        )}
        {paging}
      </dialog>

      <ErrorNotice error={calendar.error} />
      {calendar.error ? (
        <button className="fn-link" onClick={() => void calendar.refetch()}>
          重试载入日历
        </button>
      ) : calendar.data ? (
        <ScheduleWeek
          {...{
            studentId,
            relationshipId,
            days,
            day,
            week,
            inspect,
            today,
            drafts,
            adjust,
          }}
          data={calendar.data}
          setWeek={(week, date = day) =>
            setPlanView({ ...view, day: date, week })
          }
        />
      ) : (
        <p role="status">正在载入安排…</p>
      )}
      {draft && editing && (
        <AdjustDraft
          draft={draft}
          initial={editing.day}
          versions={versions}
          partial={query.isPending || query.hasNextPage || !!query.error}
          close={() => setEditing(undefined)}
          refresh={() => void refreshDrafts()}
          saved={(updated) => {
            setEditing(undefined);
            void refreshDrafts();
            setNotice(updated.name + " 已保存，尚未交付");
            if (
              updated.startsOn &&
              !visibleSpan(from, updated.startsOn, updated.endsOn)
            )
              go(weekStart(updated.startsOn));
          }}
        />
      )}
    </>
  );
}
