import { api } from "../api";
import type { components } from "../api.generated";
import { checked } from "../requests";
export async function openConversation(
  context: components["schemas"]["ConversationCreate"],
) {
  return checked(
    await api.POST("/api/v1/conversations", {
      params: { header: { "X-FitNourish-Request": "web" } },
      body: context,
    }),
  );
}
