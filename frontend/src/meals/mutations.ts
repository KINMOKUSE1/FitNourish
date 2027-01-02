import { api } from "../api";
import type { components } from "../api.generated";
import { checked } from "../requests";
export async function saveMeal(
  id: string,
  body: components["schemas"]["MealInput"],
  key: string,
) {
  return checked(
    await api.PUT("/api/v1/meals/{mealId}", {
      params: {
        path: { mealId: id },
        header: { "X-FitNourish-Request": "web", "Idempotency-Key": key },
      },
      body,
    }),
  );
}
