import { useState } from "react";
import { Link, useLoaderData, useNavigate } from "react-router";
import { api, type Identity } from "../api";
import { checked, ErrorNotice, useRequestKey } from "../requests";
import { Button } from "../ui";
import { businessToday } from "../plans/types";
import type { components } from "../api.generated";
import { statuses } from "./status";
type Actual = components["schemas"]["CalendarWorkoutActual"];
export function CalendarEntry({
  slotId,
  day,
  actual,
  compact,
}: {
  slotId: string;
  day: string;
  actual?: Actual;
  compact?: boolean;
}) {
  const me = useLoaderData<Identity>();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const requestKey = useRequestKey();
  if (actual)
    return (
      <p className={compact ? "resume" : undefined}>
        {statuses[actual.status]} · {actual.savedSets}/{actual.plannedSets} 组 ·
        实际容量 {actual.volumeKg} kg ·{" "}
        <Link to={`/${me.role}/workouts/${actual.id}`}>
          {me.role === "student"
            ? compact
              ? actual.status === "in_progress"
                ? "继续训练"
                : "查看记录"
              : "打开或续练"
            : "查看实际记录"}
        </Link>
      </p>
    );
  return (
    <>
      {!compact && (
        <>
          <p>尚无实际训练记录</p>
          <p>
            {day < businessToday()
              ? "状态：漏练（尚未开始，可补录）"
              : day === businessToday()
                ? "状态：尚未开始"
                : "状态：尚未到训练日期"}
          </p>
        </>
      )}
      <ErrorNotice error={error} />
      {me.role === "student" && (
        <Button
          disabled={busy || day > businessToday()}
          onClick={async () => {
            setBusy(true);
            setError(undefined);
            try {
              const body = { slotId, performedOn: day };
              const result = checked(
                await api.POST("/api/v1/workouts", {
                  params: {
                    header: {
                      "X-FitNourish-Request": "web",
                      "Idempotency-Key": requestKey.keyFor(body),
                    },
                  },
                  body,
                }),
              );
              await navigate(`/student/workouts/${result.id}`);
            } catch (reason) {
              setError(reason);
            } finally {
              setBusy(false);
            }
          }}
        >
          {day < businessToday()
            ? "补录这次训练"
            : compact
              ? day > businessToday()
                ? "尚未到训练日"
                : "开始训练 →"
              : "开始这次训练"}
        </Button>
      )}
    </>
  );
}
