import { render, screen, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, expect, test, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { App } from "./App";
import fixture from "./test-fixtures/plans.json";
const server = setupServer(
  http.get("*/api/v1/students/:id/plan-versions", () =>
    HttpResponse.json({ items: [], nextCursor: null }),
  ),
  http.get("*/api/v1/me", () => HttpResponse.json(fixture.coach)),
  http.get("*/api/v1/drafts/:id", () => HttpResponse.json(fixture.draft)),
  http.get("*/api/v1/library/exercises", () =>
    HttpResponse.json(fixture.exercises),
  ),
  http.get("*/api/v1/workout-templates", () =>
    HttpResponse.json({ items: [fixture.template], nextCursor: null }),
  ),
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

test("教练确认丢弃草稿后返回学员计划，不交付给学员", async () => {
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
  let discarded = false;
  server.use(
    http.delete("*/api/v1/drafts/:id", ({ request }) => {
      expect(new URL(request.url).searchParams.get("revision")).toBe("1");
      discarded = true;
      return new HttpResponse(null, { status: 204 });
    }),
    http.get("*/api/v1/students/:id/drafts", () =>
      HttpResponse.json({
        relationshipId: fixture.draft.relationshipId,
        items: [],
        nextCursor: null,
      }),
    ),
    http.get("*/api/v1/students/:id/profile", () =>
      HttpResponse.json({
        ...fixture.preview.profileSnapshot,
        relationshipId: fixture.draft.relationshipId,
      }),
    ),
    http.get("*/api/v1/students/:id/calendar", () =>
      HttpResponse.json({ studentId: fixture.draft.studentId, items: [] }),
    ),
    http.get("*/api/v1/students/:id/plan-versions", () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
  );
  try {
    const user = userEvent.setup();
    render(<App initialEntries={[`/coach/drafts/${fixture.draft.id}`]} />);
    await user.click(await screen.findByRole("button", { name: "丢弃草稿" }));
    expect(
      await screen.findByRole("heading", { name: "学员计划" }),
    ).toBeVisible();
    expect(discarded).toBe(true);
    expect(confirm).toHaveBeenCalled();
  } finally {
    confirm.mockRestore();
  }
});

test("返回已缓存草稿前重新鉴权，不在等待期间显示旧私人内容", async () => {
  let denied = false;
  let release = () => {};
  let started = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const entered = new Promise<void>((resolve) => {
    started = resolve;
  });
  server.use(
    http.get("*/api/v1/drafts/:id", async () => {
      if (!denied) return HttpResponse.json(fixture.draft);
      started();
      await held;
      return HttpResponse.json(
        { code: "RESOURCE_NOT_FOUND", message: "missing" },
        { status: 404 },
      );
    }),
    http.get("*/api/v1/students/:id/drafts", () =>
      HttpResponse.json({
        relationshipId: fixture.draft.relationshipId,
        items: [fixture.draft],
        nextCursor: null,
      }),
    ),
    http.get("*/api/v1/students/:id/profile", () =>
      HttpResponse.json({
        ...fixture.preview.profileSnapshot,
        relationshipId: fixture.draft.relationshipId,
      }),
    ),
    http.get("*/api/v1/students/:id/calendar", () =>
      HttpResponse.json({ studentId: fixture.draft.studentId, items: [] }),
    ),
    http.get("*/api/v1/students/:id/plan-versions", () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
  );
  const user = userEvent.setup();
  render(<App initialEntries={[`/coach/drafts/${fixture.draft.id}`]} />);
  await screen.findAllByLabelText("目标重量（kg）");
  await user.click(screen.getByRole("link", { name: "返回学员计划" }));
  await screen.findByRole("heading", { name: "学员计划" });
  denied = true;
  await user.click(
    await screen.findByRole("link", {
      name: new RegExp(fixture.draft.name + " · 未交付草稿"),
    }),
  );
  try {
    await act(async () => {
      await entered;
    });
    expect(screen.queryAllByLabelText("目标重量（kg）")).toHaveLength(0);
  } finally {
    release();
  }
  expect(await screen.findByRole("alert")).toHaveTextContent("已无权访问");
});

test("交付响应丢失时保留确认入口，重试复用同一幂等键", async () => {
  const keys: (string | null)[] = [];
  server.use(
    http.get("*/api/v1/drafts/:id", () =>
      HttpResponse.json(fixture.updatedDraft),
    ),
    http.post("*/api/v1/drafts/:id/preview", () =>
      HttpResponse.json(fixture.preview),
    ),
    http.post("*/api/v1/drafts/:id/deliver", ({ request }) => {
      keys.push(request.headers.get("Idempotency-Key"));
      return keys.length === 1
        ? HttpResponse.error()
        : HttpResponse.json(fixture.version, { status: 201 });
    }),
  );
  const user = userEvent.setup();
  render(<App initialEntries={[`/coach/drafts/${fixture.draft.id}`]} />);
  await user.click(await screen.findByRole("button", { name: "预览交付" }));
  await user.click(
    await screen.findByRole("button", { name: "确认交付给学员" }),
  );
  await screen.findByRole("alert");
  await user.click(screen.getByRole("button", { name: "确认交付给学员" }));
  expect(
    await screen.findByText("计划已交付。已交付内容保持只读。", {
      exact: true,
    }),
  ).toBeVisible();
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBeTruthy();
  expect(keys[1]).toBe(keys[0]);
});

test("草稿保存后才能预览，预览成功不自动交付，教练需明确确认", async () => {
  let sent: unknown;
  let delivered = false;
  server.use(
    http.put("*/api/v1/drafts/:id", async ({ request }) => {
      sent = await request.json();
      return HttpResponse.json(fixture.updatedDraft);
    }),
    http.post("*/api/v1/drafts/:id/preview", () =>
      HttpResponse.json(fixture.preview),
    ),
    http.post("*/api/v1/drafts/:id/deliver", () => {
      delivered = true;
      return HttpResponse.json(fixture.version, { status: 201 });
    }),
  );
  const user = userEvent.setup();
  render(<App initialEntries={[`/coach/drafts/${fixture.draft.id}`]} />);
  const kg = (await screen.findAllByLabelText("目标重量（kg）"))[0];
  await user.clear(kg);
  await user.type(kg, "50");
  expect(screen.getByRole("button", { name: "预览交付" })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "保存草稿" }));
  await waitFor(() =>
    expect(sent).toMatchObject({ revision: 1, kind: "training" }),
  );
  await user.click(screen.getByRole("button", { name: "预览交付" }));
  expect(
    await screen.findByRole("heading", { name: "确认交付预览" }),
  ).toBeVisible();
  expect(delivered).toBe(false);
  await user.click(screen.getByRole("button", { name: "确认交付给学员" }));
  expect(
    await screen.findByText("计划已交付。已交付内容保持只读。", {
      exact: true,
    }),
  ).toBeVisible();
  expect(delivered).toBe(true);
});

test("学员日历展示同日两次训练，并明确实际记录尚未产生", async () => {
  server.use(
    http.get("*/api/v1/me", () => HttpResponse.json(fixture.student)),
    http.get("*/api/v1/students/:id/calendar", () =>
      HttpResponse.json(fixture.calendar),
    ),
    http.get("*/api/v1/students/:id/plan-versions", () =>
      HttpResponse.json({ items: [fixture.version], nextCursor: null }),
    ),
  );
  render(<App initialEntries={["/student/calendar"]} />);
  expect(
    await screen.findByRole("heading", { name: "上午训练" }),
  ).toBeVisible();
  expect(screen.getByRole("heading", { name: "下午训练" })).toBeVisible();
  expect(screen.getAllByText("尚无实际训练记录", { exact: true })).toHaveLength(
    2,
  );
});
