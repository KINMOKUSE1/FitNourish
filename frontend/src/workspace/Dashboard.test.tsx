import { render, screen, within } from "@testing-library/react";
import { afterAll, beforeAll, expect, test } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { createMemoryRouter, RouterProvider } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Dashboard } from "./Dashboard";
import { emptyProfile } from "../test-fixtures/profile";
const server = setupServer(
  http.get("*/api/v1/me/profile", () => HttpResponse.json(emptyProfile)),
  http.get("*/api/v1/students/:id/calendar", () =>
    HttpResponse.json({
      studentId: "student",
      items: [
        {
          day: "2026-12-23",
          kind: "training",
          versionId: "v",
          workouts: [
            { id: "slot-a", title: "同名训练", exercises: [] },
            { id: "slot-b", title: "同名训练", exercises: [] },
          ],
          actual: [
            {
              id: "record-b",
              slotId: "slot-b",
              status: "in_progress",
              savedSets: 1,
              plannedSets: 3,
              volumeKg: 100,
            },
          ],
        },
      ],
      actualWorkouts: [
        {
          id: "record-b",
          title: "同名训练",
          day: "2026-12-23",
          status: "in_progress",
          savedSets: 1,
          volumeKg: 100,
        },
      ],
      actualNutrition: [],
    }),
  ),
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterAll(() => server.close());
test("同日同名训练按排期编号匹配实绩，未开始的场次保留开始入口", async () => {
  const router = createMemoryRouter(
    [
      {
        path: "/student",
        loader: () => ({
          id: "student",
          role: "student",
          email: "s@example.com",
          mustChangePassword: false,
        }),
        element: <Dashboard />,
      },
    ],
    { initialEntries: ["/student"] },
  );
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  const headings = await screen.findAllByRole("heading", { name: "同名训练" });
  expect(headings).toHaveLength(2);
  expect(
    within(headings[0].closest("article")!).getByRole("button", {
      name: "开始这次训练",
    }),
  ).toBeVisible();
  expect(
    within(headings[1].closest("article")!).getByRole("link", {
      name: "打开或续练",
    }),
  ).toHaveAttribute("href", "/student/workouts/record-b");
  expect(screen.getAllByRole("link", { name: "打开或续练" })).toHaveLength(1);
});
