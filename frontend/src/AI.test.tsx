import { shellHandlers } from "./test-fixtures/shell";
import { selectValue } from "./test-select";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { App } from "./App";
import { emptyProfile } from "./test-fixtures/profile";
import fixture from "./test-fixtures/ai.json";

const server = setupServer(
  http.get("*/api/v1/me", () => HttpResponse.json(fixture.coach)),
  http.get("*/api/v1/students/:id/profile", () =>
    HttpResponse.json(emptyProfile),
  ),
  http.get("*/api/v1/drafts/:id", () => HttpResponse.json(fixture.draft)),
  http.get("*/api/v1/students/:id/plan-versions", () =>
    HttpResponse.json({ items: [], nextCursor: null }),
  ),
  http.get("*/api/v1/workout-templates", () =>
    HttpResponse.json({ items: [], nextCursor: null }),
  ),
  http.get("*/api/v1/library/exercises", () =>
    HttpResponse.json(fixture.resources),
  ),
  http.post("*/api/v1/drafts/:id/ai-previews", () =>
    HttpResponse.json(fixture.preview),
  ),
  http.get("*/api/v1/ai-reviews/:id", () =>
    HttpResponse.json(fixture.previewReview),
  ),
  ...shellHandlers,
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

test("AI 生成使用本次最新要求，并明确采纳后才修改草稿", async () => {
  const requests: { instruction: string }[] = [];
  let decisions = 0;
  server.use(
    http.post("*/api/v1/drafts/:id/ai-previews", async ({ request }) => {
      requests.push((await request.json()) as { instruction: string });
      return HttpResponse.json(fixture.preview);
    }),
    http.post("*/api/v1/ai-previews/:id/generate", () =>
      HttpResponse.json(fixture.ready),
    ),
    http.get("*/api/v1/ai-reviews/:id", () => HttpResponse.json(fixture.ready)),
    http.post("*/api/v1/ai-reviews/:id/decision", () => {
      decisions++;
      return HttpResponse.json(fixture.accepted);
    }),
  );
  const user = userEvent.setup();
  render(<App initialEntries={[`/coach/drafts/${fixture.draft.id}`]} />);
  await user.click(await screen.findByRole("button", { name: "AI 辅助" }));
  const instruction = await screen.findByLabelText("你想怎样安排？");
  await user.clear(instruction);
  await user.type(instruction, "安排两次全身训练");
  await selectValue(screen.getByLabelText("本次发送的资料"), "fictional");
  await user.click(screen.getByRole("button", { name: "生成计划" }));
  await screen.findByRole("heading", { name: "生成的计划" });
  expect(requests[0].instruction).toBe("安排两次全身训练");
  expect(decisions).toBe(0);
  await user.click(screen.getByRole("button", { name: "调整要求" }));
  await user.clear(screen.getByLabelText("你想怎样安排？"));
  await user.type(screen.getByLabelText("你想怎样安排？"), "改为三次训练");
  await user.click(screen.getByRole("button", { name: "生成计划" }));
  await waitFor(() => expect(requests).toHaveLength(2));
  expect(requests[1].instruction).toBe("改为三次训练");
  expect(decisions).toBe(0);
});

test("已生成建议的直达链接恢复结果页，不停留在起草设置", async () => {
  server.use(
    http.get("*/api/v1/ai-reviews/:id", () => HttpResponse.json(fixture.ready)),
  );
  render(
    <App
      initialEntries={[
        `/coach/drafts/${fixture.draft.id}?aiReviewId=${fixture.ready.id}`,
      ]}
    />,
  );
  expect(
    await screen.findByRole("heading", { name: "生成的计划" }),
  ).toBeVisible();
  expect(screen.getByRole("button", { name: "采纳到草稿" })).toBeEnabled();
});
