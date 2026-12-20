import createClient from "openapi-fetch";
import type { paths, components } from "./api.generated";
export type ApiError = components["schemas"]["ApiError"];
export type Identity = components["schemas"]["Identity"];
export const api = createClient<paths>({
  baseUrl: window.location.origin,
  fetch: (request) => fetch(request),
  credentials: "same-origin",
  headers: { "X-FitNourish-Request": "web" },
});
