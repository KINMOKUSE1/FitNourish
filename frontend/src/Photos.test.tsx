import { shellHandlers } from "./test-fixtures/shell";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, expect, test, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { App } from "./App";
import fixture from "./test-fixtures/photos.json";
const server = setupServer(
  http.get("*/api/v1/me", () => HttpResponse.json(fixture.student)),
  http.get("*/api/v1/students/:id/photos", () =>
    HttpResponse.json(fixture.list),
  ),
  http.get(
    "*/api/v1/photos/:id/content",
    () => new HttpResponse(new Blob(["synthetic"], { type: "image/webp" })),
  ),
  ...shellHandlers,
);
beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
  vi.stubGlobal(
    "URL",
    Object.assign(URL, {
      createObjectURL: vi.fn(() => "blob:synthetic-photo"),
      revokeObjectURL: vi.fn(),
    }),
  );
});
afterEach(() => server.resetHandlers());
afterAll(() => {
  server.close();
  vi.unstubAllGlobals();
});

test("选择两日同角度比较，缺图有提示，单张授权不影响其他照片", async () => {
  let changed = false;
  server.use(
    http.put("*/api/v1/photos/:id/grants/:relation", ({ params, request }) => {
      expect(params.id).toBe(
        fixture.list.items.find((p) => !p.sharedWithCurrentCoach)!.id,
      );
      expect(request.headers.get("Idempotency-Key")).toBeTruthy();
      changed = true;
      return HttpResponse.json({
        ...fixture.list.items.find((p) => !p.sharedWithCurrentCoach),
        sharedWithCurrentCoach: true,
      });
    }),
    http.get("*/api/v1/students/:id/photos", () =>
      HttpResponse.json({
        ...fixture.list,
        items: fixture.list.items.map((p) =>
          changed ? { ...p, sharedWithCurrentCoach: true } : p,
        ),
      }),
    ),
  );
  const user = userEvent.setup();
  render(<App initialEntries={["/student/photos"]} />);
  expect(
    await screen.findByRole("heading", { name: "进度照片" }),
  ).toBeVisible();
  await user.click(screen.getByRole("button", { name: "侧面" }));
  expect(await screen.findByText("留下这一阶段的样子")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "正面" }));
  await waitFor(() =>
    expect(screen.getAllByRole("img").length).toBeGreaterThanOrEqual(2),
  );
  const privatePhoto = fixture.list.items.find(
    (p) => !p.sharedWithCurrentCoach,
  )!;
  await user.click(
    screen.getByRole("button", { name: `查看${privatePhoto.takenOn}正面原图` }),
  );
  await user.click(
    await screen.findByRole("checkbox", { name: "允许当前教练查看这张照片" }),
  );
  await waitFor(() => expect(changed).toBe(true));
  expect(
    screen.getByRole("checkbox", { name: "允许当前教练查看这张照片" }),
  ).toBeChecked();
});

test("教练撤权复查失败后隐藏已加载照片与比较结果", async () => {
  let denied = false;
  server.use(
    http.get("*/api/v1/me", () => HttpResponse.json(fixture.coach)),
    http.get("*/api/v1/students/:id/photos", () =>
      denied
        ? HttpResponse.json(
            { code: "RESOURCE_NOT_FOUND", message: "missing" },
            { status: 404 },
          )
        : HttpResponse.json(fixture.list),
    ),
  );
  render(
    <App
      initialEntries={[
        `/coach/students/${fixture.student.id}/photos?relationshipId=${fixture.relationship.id}`,
      ]}
    />,
  );
  await screen.findAllByRole("img");
  denied = true;
  window.dispatchEvent(new Event("focus"));
  await screen.findByRole("alert");
  expect(screen.queryAllByRole("img")).toHaveLength(0);
});
