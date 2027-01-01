import type { Identity } from "../api";
import type { components } from "../api.generated";

export function conversationDestination(
  role: Identity["role"],
  row: components["schemas"]["ConversationView"],
) {
  return `/${role}/conversations/${row.id}?kind=${row.kind}`;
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
