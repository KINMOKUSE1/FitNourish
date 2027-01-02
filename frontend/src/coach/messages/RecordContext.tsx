import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { ArrowUpRight, Dumbbell, Utensils } from "lucide-react";
import { api } from "../../api";
import { checked } from "../../requests";
import type { components } from "../../api.generated";
import { workoutQuery } from "../../workouts/queries";
import { statuses } from "../../workouts/status";
import { recordDestination } from "../../messages/links";
import { formatted } from "../../plans/nutrition-types";

export function RecordContext({
  conversation,
  actor,
  onNavigate,
  className = "chat-record-context",
  destination,
}: {
  conversation: components["schemas"]["ConversationView"];
  actor: string;
  onNavigate?: () => void;
  className?: string;
  destination?: string;
}) {
  const workout = useQuery({
    ...workoutQuery(actor, conversation.workoutLogId ?? ""),
    enabled: !conversation.recordRemoved && !!conversation.workoutLogId,
  });
  const meal = useQuery({
    queryKey: ["message-record-meal", actor, conversation.mealLogId],
    enabled: !conversation.recordRemoved && !!conversation.mealLogId,
    queryFn: async ({ signal }) =>
      checked(
        await api.GET("/api/v1/meals/{mealId}", {
          signal,
          params: { path: { mealId: conversation.mealLogId! } },
        }),
      ),
  });
  const Icon = conversation.workoutLogId ? Dumbbell : Utensils;
  const summary =
    !workout.error && workout.data
      ? statuses[workout.data.status] +
        " · " +
        workout.data.summary.savedSets +
        " 组" +
        (workout.data.summary.volumeKg > 0
          ? " · " + formatted(workout.data.summary.volumeKg) + " kg"
          : "")
      : !meal.error && meal.data
        ? formatted(meal.data.actual.energyKcal, true) +
          " kcal · " +
          meal.data.items.length +
          " 项食物"
        : "";
  const content = (
    <>
      <span className="record-context-icon">
        <Icon size={17} aria-hidden="true" />
      </span>
      <span>
        <strong>{conversation.recordLabel || "记录反馈"}</strong>
        <small>
          {[
            conversation.recordDay,
            conversation.recordRemoved ? "原记录已移除" : summary,
          ]
            .filter(Boolean)
            .join(" · ")}
        </small>
      </span>
      {!conversation.recordRemoved && (
        <ArrowUpRight size={16} aria-hidden="true" />
      )}
    </>
  );
  return conversation.recordRemoved || workout.error || meal.error ? (
    <div className={className}>{content}</div>
  ) : (
    <Link
      className={className}
      to={destination ?? recordDestination("coach", conversation)}
      onClick={onNavigate}
      aria-label={"查看原记录：" + conversation.recordLabel}
    >
      {content}
    </Link>
  );
}
