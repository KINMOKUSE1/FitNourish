import { useParams, useSearchParams, useLoaderData } from "react-router";
import { Calendar } from "../plans/Calendar";
import type { Identity } from "../api";
export function CoachCalendar() {
  const p = useParams(),
    [s] = useSearchParams(),
    me = useLoaderData<Identity>();
  return (
    <section className="card home">
      <h1>执行日历</h1>
      <Calendar
        studentId={p.studentId ?? me.id}
        relationshipId={s.get("relationshipId") ?? undefined}
      />
    </section>
  );
}
