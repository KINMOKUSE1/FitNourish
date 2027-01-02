import type { components } from "../api.generated";
import { recordDestination } from "../messages/links";
export type Conversation = components["schemas"]["ConversationView"];
export type ChatMessage = components["schemas"]["MessageView"];
export function messageDay(time: string) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(time));
  const get = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}
export const messageClock = (time: string) =>
  new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(time));
// Message time is real clock time, separate from the demo business calendar.
export function messageListTime(time: string) {
  return messageDay(time) === messageDay(new Date().toISOString())
    ? messageClock(time)
    : new Intl.DateTimeFormat("zh-CN", {
        timeZone: "Asia/Shanghai",
        month: "numeric",
        day: "numeric",
        ...(messageDay(time).slice(0, 4) !==
        messageDay(new Date().toISOString()).slice(0, 4)
          ? { year: "numeric" as const }
          : {}),
      }).format(new Date(time));
}
export function studentChatLink(row: Conversation) {
  return `/student/conversations/${row.id}?kind=${row.kind}`;
}
export function sourceRecordLink(row: Conversation) {
  const path = recordDestination("student", row);
  const [base, hash] = path.split("#");
  return `${base}${base.includes("?") ? "&" : "?"}conversation=${row.id}${hash ? `#${hash}` : ""}`;
}
export function conversationBack(
  row: Conversation | undefined,
  params: URLSearchParams,
) {
  if (
    row &&
    !row.recordRemoved &&
    params.get("source") === "workout" &&
    row.workoutLogId
  ) {
    const origin = params.get("context");
    const query = new URLSearchParams();
    if (origin === "calendar") {
      query.set("from", "calendar");
      if (row.recordDay) query.set("day", row.recordDay);
    } else if (origin === "history") {
      query.set("from", "history");
      const exercise = params.get("exerciseId");
      if (exercise) query.set("exerciseId", exercise);
    }
    return `/student/workouts/${row.workoutLogId}${query.size ? "?" + query : ""}`;
  }
  if (
    row &&
    !row.recordRemoved &&
    params.get("source") === "meal" &&
    row.mealLogId
  )
    return `/student/nutrition?day=${row.recordDay}${params.get("context") === "calendar" ? "&from=calendar" : ""}#meal-${row.mealLogId}`;
  return `/student/messages?kind=${row?.kind ?? (params.get("kind") === "feedback" ? "feedback" : "private")}`;
}

export function conversationReturn(params: URLSearchParams) {
  const id = params.get("conversation");
  return id &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
    ? `/student/conversations/${id}?kind=feedback`
    : undefined;
}
