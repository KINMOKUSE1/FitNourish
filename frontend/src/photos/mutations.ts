import { api, type ApiError } from "../api";
import type { components } from "../api.generated";
import { ApiFailure, checked } from "../requests";
export type Photo = components["schemas"]["PhotoView"];
export const photoAngles: Record<Photo["angle"], string> = {
  front: "正面",
  side: "侧面",
  back: "背面",
};
export async function uploadPhoto(
  studentId: string,
  day: string,
  angle: Photo["angle"],
  file: File,
  key: string,
): Promise<Photo> {
  const form = new FormData();
  form.append("takenOn", day);
  form.append("angle", angle);
  form.append("file", file);
  const response = await fetch(
    `/api/v1/students/${encodeURIComponent(studentId)}/photos`,
    {
      method: "POST",
      body: form,
      credentials: "same-origin",
      headers: { "X-FitNourish-Request": "web", "Idempotency-Key": key },
    },
  );
  const result: unknown = await response.json();
  if (!response.ok) throw new ApiFailure(result as ApiError);
  return result as Photo;
}
export async function sharePhoto(
  photoId: string,
  relationshipId: string,
  shared: boolean,
  key: string,
) {
  const path = { photoId, relationshipId };
  return shared
    ? checked(
        await api.PUT("/api/v1/photos/{photoId}/grants/{relationshipId}", {
          params: {
            path,
            header: { "X-FitNourish-Request": "web", "Idempotency-Key": key },
          },
        }),
      )
    : checked(
        await api.DELETE("/api/v1/photos/{photoId}/grants/{relationshipId}", {
          params: { path, header: { "X-FitNourish-Request": "web" } },
        }),
      );
}
export async function deletePhoto(photoId: string) {
  return checked(
    await api.DELETE("/api/v1/photos/{photoId}", {
      params: { path: { photoId }, header: { "X-FitNourish-Request": "web" } },
    }),
  );
}
