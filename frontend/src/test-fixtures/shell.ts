import { http, HttpResponse } from "msw";
import meals from "./meals.json";
import { emptyProfile } from "./profile";
export const shellHandlers = [
  http.get("*/api/v1/students/:id/calendar", ({ params }) =>
    HttpResponse.json({
      studentId: params.id,
      items: [],
      actualWorkouts: [],
      actualNutrition: [],
    }),
  ),
  http.get("*/api/v1/students/:id/nutrition-days/:day", ({ params }) =>
    HttpResponse.json({ ...meals.noPlan, day: params.day }),
  ),
  http.get("*/api/v1/students/:id/goals", () =>
    HttpResponse.json({
      items: [],
      current: null,
      currentRelationshipId: null,
      nextCursor: null,
    }),
  ),
  http.get("*/api/v1/me/profile", () => HttpResponse.json(emptyProfile)),
  http.get("*/api/v1/accounts/:id/avatar", () =>
    HttpResponse.json({ id: null, revision: 0 }),
  ),
  http.get("*/api/v1/relationships", () =>
    HttpResponse.json({ items: [], nextCursor: null }),
  ),
];
