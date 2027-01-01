import { queryOptions, infiniteQueryOptions } from "@tanstack/react-query";
import { api } from "./api";
import { checked } from "./requests";
import type { components } from "./api.generated";

export const draftQuery = (actor: string, draftId: string) =>
  queryOptions({
    queryKey: ["plan-draft", actor, draftId],
    queryFn: async ({ signal }) =>
      checked(
        await api.GET("/api/v1/drafts/{draftId}", {
          signal,
          params: { path: { draftId } },
        }),
      ),
  });
export const versionQuery = (actor: string, versionId: string) =>
  queryOptions({
    queryKey: ["plan-version", actor, versionId],
    queryFn: async ({ signal }) =>
      checked(
        await api.GET("/api/v1/plan-versions/{versionId}", {
          signal,
          params: { path: { versionId } },
        }),
      ),
  });
export const draftsQuery = (
  actor: string,
  studentId: string,
  relationshipId?: string,
) =>
  infiniteQueryOptions({
    queryKey: ["student-drafts", actor, studentId, relationshipId],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }) =>
      checked(
        await api.GET("/api/v1/students/{studentId}/drafts", {
          signal,
          params: {
            path: { studentId },
            query: { relationshipId, cursor: pageParam ?? undefined },
          },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
export const profileQuery = (
  actor: string,
  studentId: string,
  relationshipId?: string,
) =>
  queryOptions({
    queryKey: [
      "student-profile",
      actor,
      studentId,
      relationshipId ?? "current",
    ],
    queryFn: async ({ signal }) =>
      checked(
        await api.GET("/api/v1/students/{studentId}/profile", {
          signal,
          params: { path: { studentId }, query: { relationshipId } },
        }),
      ),
  });
export const measurementsQuery = (
  actor: string,
  studentId: string,
  relationshipId: string | undefined,
  metric: components["schemas"]["MeasurementRecord"]["metric"],
) =>
  infiniteQueryOptions({
    queryKey: [
      "body",
      actor,
      studentId,
      relationshipId ?? "self",
      "measurements",
      metric,
    ],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }) =>
      checked(
        await api.GET("/api/v1/students/{studentId}/measurements", {
          signal,
          params: {
            path: { studentId },
            query: {
              metric,
              relationshipId,
              cursor: pageParam ?? undefined,
              limit: 30,
            },
          },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
export const goalsQuery = (
  actor: string,
  studentId: string,
  relationshipId?: string,
) =>
  infiniteQueryOptions({
    queryKey: ["body", actor, studentId, relationshipId ?? "self", "goals"],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }) =>
      checked(
        await api.GET("/api/v1/students/{studentId}/goals", {
          signal,
          params: {
            path: { studentId },
            query: { relationshipId, cursor: pageParam ?? undefined },
          },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });

export const recentMeasurementsQuery = (actor: string, studentId: string, relationshipId: string) =>
  queryOptions({
    queryKey: ["body", actor, studentId, relationshipId, "overview"],
    queryFn: async ({ signal }) => checked(await api.GET("/api/v1/students/{studentId}/measurements", {
      signal,
      params: { path: { studentId }, query: { relationshipId, limit: 30 } },
    })),
  });

export const privateNoteQuery = (actor: string, relationshipId: string) =>
  queryOptions({
    queryKey: ["private-note", actor, relationshipId],
    queryFn: async ({ signal }) => checked(await api.GET("/api/v1/relationships/{relationshipId}/private-note", {
      signal, params: { path: { relationshipId } },
    })),
  });
