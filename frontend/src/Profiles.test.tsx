import { shellHandlers } from "./test-fixtures/shell";
import { selectValue } from "./test-select";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, expect, test, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { App } from "./App";
import {
  emptyProfile,
  namedProfile,
  trainingProfile,
  completeProfile,
} from "./test-fixtures/profile";
const identity = {
  id: emptyProfile.studentId,
  email: "student51@example.com",
  role: "student",
  mustChangePassword: false,
};
import avatarFixture from "./test-fixtures/avatars.json";
const server = setupServer(
  http.get("*/api/v1/accounts/:id/avatar", () =>
    HttpResponse.json(avatarFixture.empty),
  ),
  http.get("*/api/v1/me", () => HttpResponse.json(identity)),
  http.get("*/api/v1/me/profile", () => HttpResponse.json(emptyProfile)),
  http.get("*/api/v1/me/profile-suggestions", () =>
    HttpResponse.json({ items: [], nextCursor: null }),
  ),
  ...shellHandlers,
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  server.resetHandlers();
  vi.restoreAllMocks();
});
afterAll(() => server.close());

test("无效步骤链接回退到可继续的步骤", async () => {
  render(<App initialEntries={["/student/profile?step=toString"]} />);
  expect(await screen.findByLabelText("昵称")).toBeVisible();
});

test("同一教练重新绑定后不沿用上一段关系的未发送建议", async () => {
  let relationId = "00000000-0000-4000-8000-000000000050";
  server.use(
    http.get("*/api/v1/me", () =>
      HttpResponse.json({ ...identity, id: "coach-51", role: "coach" }),
    ),
    http.get("*/api/v1/students/:id/profile", () =>
      HttpResponse.json({
        ...trainingProfile,
        basic: {
          ...trainingProfile.basic,
          displayName: relationId.endsWith("50") ? "旧关系资料" : "新关系资料",
        },
        relationshipId: relationId,
      }),
    ),
    http.get("*/api/v1/relationships/:id/private-note", ({ params }) =>
      HttpResponse.json({ relationshipId: params.id, revision: 0, body: "" }),
    ),
    http.get("*/api/v1/students/:id/profile-suggestions", () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
  );
  const user = userEvent.setup();
  render(<App initialEntries={[`/coach/students/${identity.id}/profile`]} />);
  await user.click(await screen.findByRole("button", { name: "修改建议" }));
  await user.type(
    await screen.findByLabelText("给学员的修改建议"),
    "上一段关系未发送的内容",
  );
  relationId = "00000000-0000-4000-8000-000000000055";
  window.dispatchEvent(new Event("focus"));
  await screen.findAllByText("新关系资料");
  await user.click(await screen.findByRole("button", { name: "修改建议" }));
  expect(screen.getByLabelText("给学员的修改建议")).toHaveValue("");
});

test("重新聚焦后关系已解除，旧档案与备注不再显示", async () => {
  let ended = false;
  const relationId = "00000000-0000-4000-8000-000000000050";
  server.use(
    http.get("*/api/v1/me", () =>
      HttpResponse.json({ ...identity, id: "coach-51", role: "coach" }),
    ),
    http.get("*/api/v1/students/:id/profile", () =>
      ended
        ? HttpResponse.json(
            { code: "RESOURCE_NOT_FOUND", message: "missing" },
            { status: 404 },
          )
        : HttpResponse.json({ ...trainingProfile, relationshipId: relationId }),
    ),
    http.get("*/api/v1/relationships/:id/private-note", () =>
      HttpResponse.json({
        relationshipId: relationId,
        revision: 1,
        body: "私人观察",
      }),
    ),
    http.get("*/api/v1/students/:id/profile-suggestions", () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
  );
  render(
    <App
      initialEntries={[
        `/coach/students/${identity.id}/profile?relationshipId=${relationId}`,
      ]}
    />,
  );
  expect((await screen.findAllByText("小林"))[0]).toBeVisible();
  await userEvent.click(
    await screen.findByRole("button", { name: "私人备注" }),
  );
  await screen.findByLabelText("我的私人备注");
  ended = true;
  window.dispatchEvent(new Event("focus"));
  await screen.findByRole("alert");
  await waitFor(() =>
    expect(
      screen.queryByRole("heading", { name: "小林" }),
    ).not.toBeInTheDocument(),
  );
  expect(screen.queryByLabelText("我的私人备注")).not.toBeInTheDocument();
});

test("中途被要求改密后离开档案且不重放保存", async () => {
  let resetPassword = false;
  let writes = 0;
  server.use(
    http.get("*/api/v1/me", () =>
      HttpResponse.json({ ...identity, mustChangePassword: resetPassword }),
    ),
    http.patch("*/api/v1/me/profile", () => {
      writes++;
      resetPassword = true;
      return HttpResponse.json(
        { code: "PASSWORD_CHANGE_REQUIRED", message: "required" },
        { status: 403 },
      );
    }),
  );
  const user = userEvent.setup();
  render(<App initialEntries={["/student/profile?step=basic"]} />);
  await user.type(await screen.findByLabelText("昵称"), "等待保存");
  await user.click(screen.getByRole("button", { name: "保存资料" }));
  expect(
    await screen.findByText("当前是临时密码，请先换成自己的密码。"),
  ).toBeVisible();
  expect(screen.queryByLabelText("昵称")).not.toBeInTheDocument();
  expect(writes).toBe(1);
});

test("关闭未保存资料可取消，条件描述随答案显示", async () => {
  const user = userEvent.setup();
  render(<App initialEntries={["/student/profile?step=health"]} />);
  await selectValue(await screen.findByLabelText("伤病或运动限制"), "known");
  await user.type(screen.getByLabelText("伤病或运动限制描述"), "本人描述");
  await user.keyboard("{Escape}");
  await user.click(await screen.findByRole("button", { name: "继续编辑" }));
  expect(screen.getByLabelText("伤病或运动限制描述")).toHaveValue("本人描述");
  await selectValue(screen.getByLabelText("伤病或运动限制"), "none");
  expect(screen.queryByLabelText("伤病或运动限制描述")).not.toBeInTheDocument();
});

test("关系变化导致建议被拒时立即隐藏旧档案", async () => {
  const relationId = "00000000-0000-4000-8000-000000000050";
  server.use(
    http.get("*/api/v1/me", () =>
      HttpResponse.json({ ...identity, id: "coach-51", role: "coach" }),
    ),
    http.get("*/api/v1/students/:id/profile", () =>
      HttpResponse.json({ ...trainingProfile, relationshipId: relationId }),
    ),
    http.get("*/api/v1/relationships/:id/private-note", () =>
      HttpResponse.json({ relationshipId: relationId, revision: 0, body: "" }),
    ),
    http.get("*/api/v1/students/:id/profile-suggestions", () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
    http.post("*/api/v1/students/:id/profile-suggestions", () =>
      HttpResponse.json(
        { code: "RELATIONSHIP_CHANGED", message: "changed" },
        { status: 409 },
      ),
    ),
  );
  const user = userEvent.setup();
  render(
    <App
      initialEntries={[
        `/coach/students/${identity.id}/profile?relationshipId=${relationId}`,
      ]}
    />,
  );
  await user.click(await screen.findByRole("button", { name: "修改建议" }));
  await user.type(
    await screen.findByLabelText("给学员的修改建议"),
    "过期页面上的建议",
  );
  await user.click(screen.getByRole("button", { name: "发送修改建议" }));
  await screen.findByRole("alert");
  expect(
    screen.queryByRole("heading", { name: "小林" }),
  ).not.toBeInTheDocument();
  expect(screen.queryByLabelText("我的私人备注")).not.toBeInTheDocument();
});

test("教练发送修改建议，学员自述保持只读", async () => {
  const relationId = "00000000-0000-4000-8000-000000000050";
  server.use(
    http.get("*/api/v1/me", () =>
      HttpResponse.json({ ...identity, id: "coach-51", role: "coach" }),
    ),
    http.get("*/api/v1/students/:id/profile", () =>
      HttpResponse.json({ ...trainingProfile, relationshipId: relationId }),
    ),
    http.get("*/api/v1/relationships/:id/private-note", () =>
      HttpResponse.json({ relationshipId: relationId, revision: 0, body: "" }),
    ),
    http.get("*/api/v1/students/:id/profile-suggestions", () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
    http.post(
      "*/api/v1/students/:id/profile-suggestions",
      async ({ request }) => {
        const body = (await request.json()) as { body: string; step: string };
        expect(body.body).toBe("请核对饮食条件");
        expect(body.step).toBe("diet");
        expect(request.headers.get("Idempotency-Key")).toBeTruthy();
        return HttpResponse.json(
          {
            id: "suggestion-51",
            relationshipId: relationId,
            ...body,
            coachDisplayName: "林教练",
            relationshipEnded: false,
            createdAt: "2026-12-21T00:00:00Z",
          },
          { status: 201 },
        );
      },
    ),
  );
  const user = userEvent.setup();
  render(<App initialEntries={[`/coach/students/${identity.id}/profile`]} />);
  await user.click(await screen.findByRole("button", { name: "修改建议" }));
  await user.type(
    await screen.findByLabelText("给学员的修改建议"),
    "请核对饮食条件",
  );
  await selectValue(screen.getByLabelText("建议对应步骤"), "diet");
  await user.click(screen.getByRole("button", { name: "发送修改建议" }));
  expect(
    await screen.findByText("建议已发送，档案仍由学员本人修改。"),
  ).toBeVisible();
  expect(screen.queryByLabelText("昵称")).not.toBeInTheDocument();
});

test("学员从通知进入档案建议后自行补充，不显示私人备注", async () => {
  server.use(
    http.put(
      "*/api/v1/notifications/:id/read",
      () => new HttpResponse(null, { status: 204 }),
    ),
    http.get("*/api/v1/notifications", () =>
      HttpResponse.json({
        items: [
          {
            id: "notice-51",
            relationshipId: "relation-51",
            kind: "profile_suggestion",
            createdAt: "2026-12-21T00:00:00Z",
            readAt: null,
          },
        ],
        nextCursor: null,
      }),
    ),
    http.get("*/api/v1/me/profile-suggestions", () =>
      HttpResponse.json({
        items: [
          {
            id: "suggestion-51",
            relationshipId: "relation-51",
            body: "请补充每周训练天数",
            step: "training",
            coachDisplayName: "林教练",
            relationshipEnded: false,
            createdAt: "2026-12-21T00:00:00Z",
          },
        ],
        nextCursor: null,
      }),
    ),
  );
  const user = userEvent.setup();
  render(<App initialEntries={["/student/notifications"]} />);
  expect(await screen.findByRole("heading", { name: "通知" })).toBeVisible();
  await user.click(await screen.findByRole("button", { name: "查看建议" }));
  expect(await screen.findByText("请补充每周训练天数")).toBeVisible();
  await user.click(screen.getByRole("link", { name: "去补充训练条件" }));
  expect(await screen.findByLabelText("每周可练天数")).toBeVisible();
  expect(screen.queryByLabelText("我的私人备注")).not.toBeInTheDocument();
});

test("教练查看学员自述只读，私人备注单独保存", async () => {
  const relationId = "00000000-0000-4000-8000-000000000050";
  server.use(
    http.get("*/api/v1/me", () =>
      HttpResponse.json({ ...identity, id: "coach-51", role: "coach" }),
    ),
    http.get("*/api/v1/students/:id/profile", () =>
      HttpResponse.json({ ...trainingProfile, relationshipId: relationId }),
    ),
    http.get("*/api/v1/relationships/:id/private-note", () =>
      HttpResponse.json({ relationshipId: relationId, revision: 0, body: "" }),
    ),
    http.get("*/api/v1/students/:id/profile-suggestions", () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
    http.put("*/api/v1/relationships/:id/private-note", async ({ request }) => {
      expect(await request.json()).toEqual({ revision: 0, body: "仅自己可见" });
      return HttpResponse.json({
        relationshipId: relationId,
        revision: 1,
        body: "仅自己可见",
      });
    }),
  );
  const user = userEvent.setup();
  render(<App initialEntries={[`/coach/students/${identity.id}/profile`]} />);
  expect(
    await screen.findByRole("heading", { name: "学员档案" }),
  ).toBeVisible();
  expect((await screen.findAllByText("小林"))[0]).toBeVisible();
  expect(screen.queryByLabelText("昵称")).not.toBeInTheDocument();
  await user.click(await screen.findByRole("button", { name: "私人备注" }));
  await user.type(await screen.findByLabelText("我的私人备注"), "仅自己可见");
  await user.click(screen.getByRole("button", { name: "保存私人备注" }));
  expect(await screen.findByText("备注已保存。")).toBeVisible();
});

test("保存失败和版本冲突都保留输入，不自动重复提交", async () => {
  let writes = 0;
  server.use(
    http.patch("*/api/v1/me/profile", () => {
      writes++;
      return HttpResponse.error();
    }),
  );
  const user = userEvent.setup();
  render(<App initialEntries={["/student/profile?step=basic"]} />);
  await user.type(await screen.findByLabelText("昵称"), "未保存的自述");
  await user.click(screen.getByRole("button", { name: "保存资料" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "无法连接服务，请重试。",
  );
  expect(screen.getByLabelText("昵称")).toHaveValue("未保存的自述");
  expect(writes).toBe(1);
  server.use(
    http.patch("*/api/v1/me/profile", () => {
      writes++;
      return HttpResponse.json(
        { code: "REVISION_CONFLICT", message: "conflict" },
        { status: 409 },
      );
    }),
  );
  await user.click(screen.getByRole("button", { name: "保存资料" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("输入已保留");
  expect(screen.getByLabelText("昵称")).toHaveValue("未保存的自述");
  expect(writes).toBe(2);
});

test("训练资料已齐时单独补齐饮食，切换步骤保留先前填写", async () => {
  server.use(
    http.get("*/api/v1/me/profile", () => HttpResponse.json(trainingProfile)),
    http.patch("*/api/v1/me/profile", async ({ request }) => {
      const body = (await request.json()) as {
        revision: number;
        diet: { mealsPerDay: number; allergies: string };
      };
      expect(body.revision).toBe(1);
      expect(body.diet.mealsPerDay).toBe(3);
      expect(body.diet.allergies).toBe("none");
      return HttpResponse.json(completeProfile);
    }),
  );
  const user = userEvent.setup();
  render(<App initialEntries={["/student/profile?step=diet"]} />);
  await screen.findByLabelText("饮食类型");
  await user.type(screen.getByLabelText("饮食类型"), "普通饮食");
  await user.type(screen.getByLabelText("每日餐次"), "3");
  await selectValue(screen.getByLabelText("过敏情况"), "none");
  await user.click(screen.getByRole("button", { name: "保存资料" }));
  await user.click(await screen.findByRole("button", { name: /我的训练/ }));
  expect(await screen.findByLabelText("每周可练天数")).toHaveValue(3);
});

test("学员保存本步并返回首页后可以继续填写，已保存字段保留", async () => {
  let saved = false;
  server.use(
    http.get("*/api/v1/me/profile", () =>
      HttpResponse.json(saved ? namedProfile : emptyProfile),
    ),
    http.patch("*/api/v1/me/profile", async ({ request }) => {
      const body = (await request.json()) as {
        revision: number;
        basic: { displayName: string };
      };
      expect(body.revision).toBe(0);
      expect(body.basic.displayName).toBe("小林");
      saved = true;
      return HttpResponse.json(namedProfile);
    }),
  );
  const user = userEvent.setup();
  render(<App initialEntries={["/student/profile?step=basic"]} />);
  await user.type(await screen.findByLabelText("昵称"), "小林");
  await user.click(screen.getByRole("button", { name: "保存资料" }));
  await screen.findByText("基础资料已保存");
  await user.click(await screen.findByRole("button", { name: "编辑基础资料" }));
  await waitFor(() =>
    expect(screen.getByLabelText("昵称")).toHaveValue("小林"),
  );
});
