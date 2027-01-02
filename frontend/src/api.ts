import createClient from "openapi-fetch";
import { setBusinessDate } from "./business-time";
import type { paths, components } from "./api.generated";
export type ApiError = components["schemas"]["ApiError"];
export type Identity = components["schemas"]["Identity"];
export const api = createClient<paths>({
  baseUrl: window.location.origin,
  fetch: (request) => fetch(request),
  credentials: "same-origin",
});

// Set the account clock before route loaders request date-dependent data.
api.use({
  onResponse({ request, response }) {
    const path = new URL(request.url).pathname;
    if (path === "/api/v1/me" || path === "/api/v1/sessions") {
      setBusinessDate(response.headers.get("X-FitNourish-Business-Date"));
    } else if (path === "/api/v1/sessions/current" && response.ok) {
      setBusinessDate(null);
    }
  },
});
