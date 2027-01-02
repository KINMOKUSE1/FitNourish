import { api } from "../api";
import type { components } from "../api.generated";
import { checked } from "../requests";
export async function saveMeasurement(
  studentId: string,
  body: components["schemas"]["MeasurementCreate"],
  key: string,
  item?: { id: string; revision: number },
) {
  return item
    ? checked(
        await api.PATCH("/api/v1/measurements/{measurementId}", {
          params: {
            path: { measurementId: item.id },
            header: { "X-FitNourish-Request": "web" },
          },
          body: { ...body, revision: item.revision },
        }),
      )
    : checked(
        await api.POST("/api/v1/students/{studentId}/measurements", {
          params: {
            path: { studentId },
            header: { "X-FitNourish-Request": "web", "Idempotency-Key": key },
          },
          body,
        }),
      );
}
export async function saveGoal(
  studentId: string,
  body: components["schemas"]["GoalCreate"],
  key: string,
) {
  return checked(
    await api.POST("/api/v1/students/{studentId}/goals", {
      params: {
        path: { studentId },
        header: { "X-FitNourish-Request": "web", "Idempotency-Key": key },
      },
      body,
    }),
  );
}
