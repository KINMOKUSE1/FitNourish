import type { Identity } from "../api";
import type { components } from "../api.generated";

export function conversationDestination(
  role: Identity["role"],
  row: components["schemas"]["ConversationView"],
) {
  if (role === "coach")
    return `/coach/conversations/${row.id}?kind=${row.kind}`;
  if (row.kind === "private" || row.recordRemoved)
    return `/${role}/conversations/${row.id}`;
  if (row.workoutLogId)
    return `/${role}/workouts/${row.workoutLogId}?feedback=1`;
  return role === "student"
    ? `/student/nutrition?day=${row.recordDay}&feedbackMeal=${row.mealLogId}#meal-${row.mealLogId}`
    : `/coach/students/${row.studentId}/nutrition?day=${row.recordDay}&relationshipId=${row.relationshipId}&feedbackMeal=${row.mealLogId}#meal-${row.mealLogId}`;
}

// Opening a source record must not open a second copy of the conversation.
export function recordDestination(
  role: Identity["role"],
  row: components["schemas"]["ConversationView"],
) {
  if (row.workoutLogId) return `/${role}/workouts/${row.workoutLogId}`;
  return role === "student"
    ? `/student/nutrition?day=${row.recordDay}#meal-${row.mealLogId}`
    : `/coach/students/${row.studentId}/nutrition?day=${row.recordDay}&relationshipId=${row.relationshipId}#meal-${row.mealLogId}`;
}
