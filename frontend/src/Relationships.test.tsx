import { shellHandlers } from "./test-fixtures/shell";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { App } from "./App";
import { emptyProfile } from "./test-fixtures/profile";
import avatarFixture from "./test-fixtures/avatars.json";
const server = setupServer(
  http.post("*/api/v1/invitations/avatar", () =>
    HttpResponse.json(avatarFixture.denied, { status: 404 }),
  ),
  http.get("*/api/v1/accounts/:id/avatar", () =>
    HttpResponse.json(avatarFixture.empty),
  ),
  http.get("*/api/v1/me/profile", () => HttpResponse.json(emptyProfile)),
  http.get("*/api/v1/me", () =>
    HttpResponse.json(
      { code: "SESSION_EXPIRED", message: "expired" },
      { status: 401 },
    ),
  ),
  ...shellHandlers,
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
test("邀请注册保留 fragment 入口，登录后回到预览而非自动接受", async () => {
  render(<App initialEntries={["/invite#code=secret-invite"]} />);
  const u = userEvent.setup();
  await u.click(await screen.findByRole("link", { name: "创建学员账号" }));
  expect(screen.getByLabelText("使用身份")).toHaveTextContent("学员");
  server.use(
    http.post("*/api/v1/accounts", () =>
      HttpResponse.json({}, { status: 201 }),
    ),
  );
  await u.type(screen.getByLabelText("邮箱"), "student@example.com");
  await u.type(screen.getByLabelText("密码"), "Password123!");
  await u.type(screen.getByLabelText("确认密码"), "Password123!");
  await u.click(screen.getByRole("button", { name: "创建账号" }));
  await screen.findByText("注册成功，请登录");
  server.use(
    http.post("*/api/v1/sessions", () =>
      HttpResponse.json({
        id: "s",
        role: "student",
        email: "student@example.com",
        mustChangePassword: false,
      }),
    ),
    http.get("*/api/v1/me", () =>
      HttpResponse.json({
        id: "s",
        role: "student",
        email: "student@example.com",
        mustChangePassword: false,
      }),
    ),
    http.post("*/api/v1/invitations/preview", () =>
      HttpResponse.json({
        coachId: "c",
        displayName: "林教练",
        introduction: "力量训练",
        sharingNotice: "共享历史实绩",
        currentRelationshipId: null,
        currentCoachDisplayName: null,
        changeNotice: "旧计划停止",
      }),
    ),
  );
  await u.type(await screen.findByLabelText("邮箱"), "student@example.com");
  await u.type(screen.getByLabelText("密码"), "Password123!");
  await u.click(screen.getByRole("button", { name: "登录" }));
  expect(await screen.findByRole("heading", { name: "林教练" })).toBeVisible();
  expect(
    screen.getByRole("button", { name: /确认加入指导|确认更换指导教练/ }),
  ).toBeVisible();
});
const student = {
  id: "student-id",
  email: "student@example.com",
  role: "student",
  mustChangePassword: false,
};
const preview = {
  coachId: "coach-id",
  displayName: "陈教练",
  introduction: "耐力训练",
  sharingNotice: "共享历史实绩",
  currentRelationshipId: "old-relation",
  currentCoachDisplayName: "原教练",
  changeNotice: "原计划停止",
};
test("取消更换不写关系，确认前关系变化必须重新预览", async () => {
  let accepts = 0;
  server.use(
    http.get("*/api/v1/me", () => HttpResponse.json(student)),
    http.post("*/api/v1/invitations/preview", () => HttpResponse.json(preview)),
    http.post("*/api/v1/invitations/accept", async ({ request }) => {
      accepts++;
      expect(await request.json()).toEqual({
        code: "test-code",
        expectedRelationshipId: "old-relation",
      });
      return HttpResponse.json(
        { code: "RELATIONSHIP_CHANGED", message: "changed" },
        { status: 409 },
      );
    }),
  );
  render(<App initialEntries={["/invite#code=test-code"]} />);
  expect(await screen.findByText("原教练")).toBeVisible();
  expect(accepts).toBe(0);
  await userEvent.click(
    screen.getByRole("button", { name: /确认加入指导|确认更换指导教练/ }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent("请重新查看邀请");
  expect(
    screen.queryByRole("button", { name: /确认加入指导|确认更换指导教练/ }),
  ).not.toBeInTheDocument();
});
test("修改邀请码后隐藏旧教练确认，必须重新预览", async () => {
  server.use(
    http.get("*/api/v1/me", () => HttpResponse.json(student)),
    http.post("*/api/v1/invitations/preview", () => HttpResponse.json(preview)),
  );
  render(<App initialEntries={["/invite#code=test-code"]} />);
  await screen.findByRole("heading", { name: "陈教练" });
  await userEvent.clear(screen.getByLabelText("邀请码或邀请链接"));
  await userEvent.type(
    screen.getByLabelText("邀请码或邀请链接"),
    "different-code",
  );
  expect(
    screen.queryByRole("button", { name: /确认加入指导|确认更换指导教练/ }),
  ).not.toBeInTheDocument();
});
test("解除指导需要二次确认，取消保持关系，确认后显示已结束", async () => {
  let ended = false;
  server.use(
    http.get("*/api/v1/me", () => HttpResponse.json(student)),
    http.get("*/api/v1/relationships", () =>
      HttpResponse.json({
        items: [
          {
            id: "r",
            coachId: "c",
            studentId: "student-id",
            coachDisplayName: "林教练",
            startedAt: "2026-12-21T00:00:00Z",
            endedAt: ended ? "2026-12-21T01:00:00Z" : null,
            endedBy: ended ? "student-id" : null,
          },
        ],
        nextCursor: null,
      }),
    ),
    http.post("*/api/v1/relationships/r/end", async ({ request }) => {
      expect(await request.json()).toEqual({ confirm: true });
      ended = true;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  render(<App initialEntries={["/student/relationships"]} />);
  const u = userEvent.setup();
  await u.click(await screen.findByRole("button", { name: "结束这段指导" }));
  expect(
    screen.getByText("已有个人记录会保留，你仍可以自主记录。"),
  ).toBeVisible();
  await u.click(screen.getByRole("button", { name: "继续指导" }));
  expect(ended).toBe(false);
  await u.click(screen.getByRole("button", { name: "结束这段指导" }));
  await u.click(screen.getByRole("button", { name: "确认结束指导" }));
  expect(await screen.findByText("指导已结束，个人记录仍然保留")).toBeVisible();
});
test("失效邀请不显示接受按钮，并提供索取新邀请说明", async () => {
  server.use(
    http.get("*/api/v1/me", () => HttpResponse.json(student)),
    http.post("*/api/v1/invitations/preview", () =>
      HttpResponse.json(
        { code: "INVITATION_INVALID", message: "invalid" },
        { status: 409 },
      ),
    ),
  );
  render(<App initialEntries={["/invite#code=expired"]} />);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "请向教练索取新邀请",
  );
  expect(
    screen.queryByRole("button", { name: /确认加入指导|确认更换指导教练/ }),
  ).not.toBeInTheDocument();
});
test("邀请页切换账号重新预览，不沿用前一账号结果或自动提交", async () => {
  server.use(
    http.get("*/api/v1/me", () => HttpResponse.json(student)),
    http.post("*/api/v1/invitations/preview", () => HttpResponse.json(preview)),
  );
  render(<App initialEntries={["/invite#code=private-code"]} />);
  await screen.findByRole("heading", { name: "陈教练" });
  server.use(
    http.get("*/api/v1/me", () =>
      HttpResponse.json({ ...student, id: "another-student" }),
    ),
  );
  server.use(
    http.post("*/api/v1/invitations/preview", () =>
      HttpResponse.json({ ...preview, displayName: "重新验证的教练" }),
    ),
  );
  window.dispatchEvent(new Event("focus"));
  await screen.findByLabelText("邀请码或邀请链接");
  await screen.findByRole("heading", { name: "重新验证的教练" });
  expect(screen.getByLabelText("邀请码或邀请链接")).toHaveValue("private-code");
  expect(
    screen.queryByRole("heading", { name: "陈教练" }),
  ).not.toBeInTheDocument();
});

test("首次加入仅说明共享范围，不提示结束不存在的旧关系", async () => {
  server.use(
    http.get("*/api/v1/me", () => HttpResponse.json(student)),
    http.post("*/api/v1/invitations/preview", () =>
      HttpResponse.json({
        ...preview,
        currentRelationshipId: null,
        currentCoachDisplayName: null,
        changeNotice: "更换将结束原关系",
      }),
    ),
  );
  render(<App initialEntries={["/invite#code=first-invitation"]} />);
  await screen.findByRole("heading", { name: "陈教练" });
  await userEvent.click(screen.getByRole("button", { name: "完整共享说明" }));
  expect(screen.getByText("共享历史实绩")).toBeVisible();
  expect(screen.queryByText("更换将结束原关系")).not.toBeInTheDocument();
  expect(screen.queryByText(/原计划停止，移除/)).not.toBeInTheDocument();
});

test("接受时凭据被重置会进入改密，不自动重放接受请求", async () => {
  let reset = false;
  let accepts = 0;
  server.use(
    http.get("*/api/v1/me", () =>
      HttpResponse.json({ ...student, mustChangePassword: reset }),
    ),
    http.post("*/api/v1/invitations/preview", () => HttpResponse.json(preview)),
    http.post("*/api/v1/invitations/accept", () => {
      reset = true;
      accepts++;
      return HttpResponse.json(
        { code: "PASSWORD_CHANGE_REQUIRED", message: "Change required" },
        { status: 403 },
      );
    }),
  );
  render(<App initialEntries={["/invite#code=reset-invitation"]} />);
  await userEvent.click(
    await screen.findByRole("button", {
      name: /确认加入指导|确认更换指导教练/,
    }),
  );
  expect(await screen.findByLabelText("当前临时密码")).toBeVisible();
  expect(accepts).toBe(1);
});
