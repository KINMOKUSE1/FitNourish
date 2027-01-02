import { infiniteQueryOptions } from "@tanstack/react-query";
import { api } from "../api";
import { checked } from "../requests";
export const studentNotificationsQuery = (actor: string) =>
  infiniteQueryOptions({
    queryKey: ["student-notifications", actor],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }) =>
      checked(
        await api.GET("/api/v1/notifications", {
          signal,
          params: { query: { cursor: pageParam ?? undefined } },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
export async function readStudentNotification(id: string) {
  checked(
    await api.PUT("/api/v1/notifications/{notificationId}/read", {
      params: {
        path: { notificationId: id },
        header: { "X-FitNourish-Request": "web" },
      },
    }),
  );
}
