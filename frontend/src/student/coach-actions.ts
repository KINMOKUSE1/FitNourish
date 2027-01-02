import { api } from "../api";
import { checked } from "../requests";
export async function previewInvitation(code: string, signal?: AbortSignal) {
  return checked(
    await api.POST("/api/v1/invitations/preview", {
      signal,
      params: { header: { "X-FitNourish-Request": "web" } },
      body: { code },
    }),
  );
}
export async function acceptInvitation(
  code: string,
  expectedRelationshipId: string | null,
  key: string,
) {
  return checked(
    await api.POST("/api/v1/invitations/accept", {
      params: {
        header: { "X-FitNourish-Request": "web", "Idempotency-Key": key },
      },
      body: { code, expectedRelationshipId },
    }),
  );
}
export async function endCoaching(relationshipId: string) {
  return checked(
    await api.POST("/api/v1/relationships/{relationshipId}/end", {
      params: {
        path: { relationshipId },
        header: { "X-FitNourish-Request": "web" },
      },
      body: { confirm: true },
    }),
  );
}
// Accept a code or extract the code fragment from a pasted link; never fetch that link.
export function invitationCode(input: string) {
  const value = input.trim();
  if (!value) return "";
  if (
    value.includes("#") ||
    value.startsWith("http") ||
    value.startsWith("/")
  ) {
    try {
      const parsed = new URL(value, window.location.origin);
      return new URLSearchParams(parsed.hash.slice(1)).get("code") ?? "";
    } catch {
      return "";
    }
  }
  return value;
}
