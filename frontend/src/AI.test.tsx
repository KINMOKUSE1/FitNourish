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
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

test("预览后修改生成要求会使原预览失效，不能带着旧授权发送旧输入", async () => {
  const user = userEvent.setup();
  render(<App initialEntries={[`/coach/drafts/${fixture.draft.id}`]} />);
  await user.click(
    await screen.findByText("AI 辅助起草与修改", { exact: true }),
  );
  await user.click(
    await screen.findByLabelText(`允许使用 ${fixture.resources.items[0].name}`),
  );
  await user.clear(screen.getByLabelText("AI 修改要求"));
  await user.type(screen.getByLabelText("AI 修改要求"), "演示起草");
  await user.click(screen.getByRole("button", { name: "预览将使用的数据" }));
  await screen.findByRole("region", { name: "AI 输入预览" });
  await waitFor(() =>
    expect(screen.getByLabelText("本次资料授权")).toBeEnabled(),
  );
  await user.selectOptions(screen.getByLabelText("本次资料授权"), "fictional");
  await user.click(screen.getByLabelText("我已核对预览内容"));
  expect(screen.getByRole("button", { name: "生成待审建议" })).toBeEnabled();
  await user.type(screen.getByLabelText("AI 修改要求"), "，改到后天");
  expect(screen.getByRole("button", { name: "生成待审建议" })).toBeDisabled();
  expect(screen.getByLabelText("我已核对预览内容")).not.toBeChecked();
});
