import type { Identity } from "../api";
import type { components } from "../api.generated";

export function conversationDestination(
  role: Identity["role"],
  row: components["schemas"]["ConversationView"],
) {
  if (row.kind === "private" || row.recordRemoved)
    return `/${role}/conversations/${row.id}`;
  if (row.workoutLogId)
    return `/${role}/workouts/${row.workoutLogId}?feedback=1`;
  return role === "student"
    ? `/student/nutrition?day=${row.recordDay}&feedbackMeal=${row.mealLogId}#meal-${row.mealLogId}`
    : `/coach/students/${row.studentId}/nutrition?day=${row.recordDay}&relationshipId=${row.relationshipId}&feedbackMeal=${row.mealLogId}#meal-${row.mealLogId}`;
}
