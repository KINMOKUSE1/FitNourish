import { api } from "../api";
import type { components } from "../api.generated";
import { checked } from "../requests";
export async function createAutonomousWorkout(
  body: components["schemas"]["AutonomousWorkoutCreate"],
  key: string,
) {
  return checked(
    await api.POST("/api/v1/workouts", {
      params: {
        header: { "X-FitNourish-Request": "web", "Idempotency-Key": key },
      },
      body,
    }),
  );
}
