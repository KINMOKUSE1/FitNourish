import { shellHandlers } from "./test-fixtures/shell";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { App } from "./App";
import fixture from "./test-fixtures/messages.json";

const server = setupServer(
  http.get("*/api/v1/me", () => HttpResponse.json(fixture.student)),
  http.put(
    "*/api/v1/conversations/:id/read",
    () => new HttpResponse(null, { status: 204 }),
  ),
  ...shellHandlers,
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

test("教练收件箱的反馈通知标明对应学员", async () => {
  server.use(
    http.get("*/api/v1/me", () => HttpResponse.json(fixture.coach)),
    http.get("*/api/v1/conversations", () =>
      HttpResponse.json(fixture.coachInbox),
    ),
  );
  render(<App initialEntries={["/coach/messages"]} />);
  expect(await screen.findByRole("button", { name: "记录评论" })).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "记录评论" }));
  expect(
    (await screen.findAllByRole("link", { name: /学员/ }))[0],
  ).toBeVisible();
});

test("发送断网保留输入和消息标识，确认成功后才清空", async () => {
  let current: typeof fixture.empty | typeof fixture.after = fixture.empty;
  const ids: string[] = [];
  server.use(
    http.get("*/api/v1/conversations/:id/messages", () =>
      HttpResponse.json(current),
    ),
    http.post("*/api/v1/conversations/:id/messages", async ({ request }) => {
      const body = (await request.json()) as {
        clientMessageId: string;
        body: string;
      };
      ids.push(body.clientMessageId);
      expect(body.body).toBe("今天已完成");
      if (ids.length === 1) return HttpResponse.error();
      current = structuredClone(fixture.after);
      current.items[0].clientMessageId = body.clientMessageId;
      if (current.conversation.lastMessage)
        current.conversation.lastMessage.clientMessageId = body.clientMessageId;
      return HttpResponse.json(
        { ...fixture.sent, clientMessageId: body.clientMessageId },
        { status: 201 },
      );
    }),
  );
  const user = userEvent.setup();
  render(
    <App initialEntries={[`/student/conversations/${fixture.private.id}`]} />,
  );
  const input = await screen.findByRole("textbox");
  await user.type(input, "今天已完成");
  await user.click(screen.getByRole("button", { name: "发送消息" }));
  await screen.findByRole("alert");
  expect(input).toHaveValue("今天已完成");
  await user.click(screen.getByRole("button", { name: "发送消息" }));
  expect(await screen.findByText("今天已完成", {})).toBeVisible();
  expect(input).toHaveValue("");
  expect(ids).toHaveLength(2);
  expect(ids[0]).toBe(ids[1]);
});

test("结束关系的原私聊可回看，但发送入口禁用", async () => {
  server.use(
    http.get("*/api/v1/conversations/:id/messages", () =>
      HttpResponse.json(fixture.readonly),
    ),
  );
  render(
    <App initialEntries={[`/student/conversations/${fixture.private.id}`]} />,
  );
  expect(
    await screen.findByText("指导关系已结束，聊天记录可以继续查看", {}),
  ).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "发送消息" }),
  ).not.toBeInTheDocument();
  expect(screen.getByText("今天已完成", {})).toBeVisible();
});

test("旧教练切回页面重新鉴权失败后，原记录反馈不再显示", async () => {
  let revoked = false;
  server.use(
    http.get("*/api/v1/me", () => HttpResponse.json(fixture.coach)),
    http.get("*/api/v1/conversations/:id/messages", () =>
      revoked
        ? HttpResponse.json(fixture.denied, { status: 404 })
        : HttpResponse.json(fixture.coachFeedbackMessages),
    ),
  );
  render(
    <App initialEntries={[`/coach/conversations/${fixture.feedback.id}`]} />,
  );
  await screen.findByText("动作感觉如何？", {});
  revoked = true;
  fireEvent(window, new Event("focus"));
  await screen.findByText("内容不存在或已无权访问。", {});
  await waitFor(() =>
    expect(screen.queryByText("动作感觉如何？", {})).not.toBeInTheDocument(),
  );
});
