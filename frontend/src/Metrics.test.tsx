import { shellHandlers } from "./test-fixtures/shell";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { App } from "./App";
import fixture from "./test-fixtures/metrics.json";

const identity = {
  id: fixture.studentId,
  email: "metrics@example.com",
  role: "student",
  mustChangePassword: false,
};
const server = setupServer(
  http.get("*/api/v1/me", () => HttpResponse.json(identity)),
  http.get("*/api/v1/students/:id/measurements", () =>
    HttpResponse.json(fixture.measurements),
  ),
  http.get("*/api/v1/students/:id/goals", () =>
    HttpResponse.json(fixture.goals),
  ),
  ...shellHandlers,
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

test("展示真实目标进度，并允许学员更正测量值", async () => {
  let sent: unknown;
  let current = structuredClone(fixture.measurements);
  server.use(
    http.get("*/api/v1/students/:id/measurements", () =>
      HttpResponse.json(current),
    ),
    http.patch("*/api/v1/measurements/:id", async ({ request }) => {
      const body = (await request.json()) as {
        value: number;
        revision: number;
      };
      sent = body;
      current = {
        ...current,
        items: [
          {
            ...current.items[0],
            value: body.value,
            revision: body.revision + 1,
          },
        ],
      };
      return HttpResponse.json(current.items[0]);
    }),
  );
  const user = userEvent.setup();
  render(<App initialEntries={["/student/body"]} />);
  expect(await screen.findByText("40%")).toBeVisible();
  await user.click((await screen.findAllByRole("button", { name: /kg/ }))[0]);
  const input = screen.getByLabelText("体重数值");
  await user.clear(input);
  await user.type(input, "75");
  await user.click(screen.getByRole("button", { name: "保存更正" }));
  expect(await screen.findByText("测量已保存")).toBeVisible();
  expect(sent).toMatchObject({ metric: "weight_kg", value: 75, revision: 1 });
  await user.click((await screen.findAllByRole("button", { name: /kg/ }))[0]);
  const nextInput = await screen.findByLabelText("体重数值");
  await user.clear(nextInput);
  await user.type(nextInput, "74");
  await user.click(screen.getByRole("button", { name: "保存更正" }));
  await waitFor(() => expect(sent).toMatchObject({ value: 74, revision: 2 }));
});

test("教练只读页面在重新聚焦且关系解除后隐藏旧测量和目标", async () => {
  let ended = false;
  server.use(
    http.get("*/api/v1/me", () =>
      HttpResponse.json({ ...identity, id: "coach52", role: "coach" }),
    ),
    http.get("*/api/v1/students/:id/measurements", () =>
      ended
        ? HttpResponse.json(
            { code: "RESOURCE_NOT_FOUND", message: "missing" },
            { status: 404 },
          )
        : HttpResponse.json(fixture.measurements),
    ),
  );
  render(
    <App
      initialEntries={[
        `/coach/students/${fixture.studentId}/body?relationshipId=00000000-0000-4000-8000-000000000052`,
      ]}
    />,
  );
  expect(await screen.findByText("40%")).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "更正" }),
  ).not.toBeInTheDocument();
  ended = true;
  window.dispatchEvent(new Event("focus"));
  expect(await screen.findByRole("alert")).toHaveTextContent("已无权访问");
  expect(screen.queryByText("40%")).not.toBeInTheDocument();
});
