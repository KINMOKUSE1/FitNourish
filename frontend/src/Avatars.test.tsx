import { shellHandlers } from "./test-fixtures/shell";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, expect, test, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { App } from "./App";
import fixture from "./test-fixtures/avatars.json";
import { File as NativeFile } from "node:buffer";

const server = setupServer(
  http.get("*/api/v1/me", () => HttpResponse.json(fixture.student)),
  http.get("*/api/v1/me/profile", () => HttpResponse.json(fixture.profile)),
  http.get("*/api/v1/me/profile-suggestions", () =>
    HttpResponse.json({ items: [], nextCursor: null }),
  ),
  http.get(
    "*/api/v1/avatars/:id/content",
    () =>
      new HttpResponse(
        Uint8Array.from(atob(fixture.contentBase64), (character) =>
          character.charCodeAt(0),
        ),
        { headers: { "Content-Type": "image/webp" } },
      ),
  ),
  ...shellHandlers,
);
beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
  vi.stubGlobal(
    "URL",
    Object.assign(URL, {
      createObjectURL: vi.fn(() => "blob:recorded-avatar"),
      revokeObjectURL: vi.fn(),
    }),
  );
});
afterEach(() => server.resetHandlers());
afterAll(() => {
  server.close();
  vi.unstubAllGlobals();
});

test("上传结果丢失后即使刷新看见新头像，重试仍保持原预期标识与幂等键", async () => {
  let saved = false;
  const requests: {
    expected: FormDataEntryValue | null;
    key: string | null;
  }[] = [];
  server.use(
    http.get("*/api/v1/accounts/:id/avatar", () =>
      HttpResponse.json(saved ? fixture.uploaded : fixture.empty),
    ),
    http.put("*/api/v1/me/avatar", async ({ request }) => {
      const data = await request.formData();
      requests.push({
        expected: data.get("expectedAvatarId"),
        key: request.headers.get("Idempotency-Key"),
      });
      saved = true;
      return requests.length === 1
        ? HttpResponse.error()
        : HttpResponse.json(fixture.uploaded);
    }),
  );
  const user = userEvent.setup();
  render(<App initialEntries={["/student/profile"]} />);
  await user.click(await screen.findByRole("button", { name: "更换头像" }));
  await user.upload(
    screen.getByLabelText(/头像文件/),
    new NativeFile(["chosen image"], "avatar.png", {
      type: "image/png",
    }) as unknown as File,
  );
  await user.click(screen.getByRole("button", { name: "保存头像" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("无法连接服务");
  fireEvent.focus(window);
  await screen.findByRole("img", { name: "头像" });
  await user.click(screen.getByRole("button", { name: "保存头像" }));
  await screen.findByText("头像已保存。", {});
  expect(requests).toHaveLength(2);
  expect(requests[0].key).toBeTruthy();
  expect(requests[1]).toEqual(requests[0]);
  expect(requests[1].expected).toBe("");
});

test("清除只提交所见头像，刷新为空且原档案完成度保留", async () => {
  let removed = false;
  server.use(
    http.get("*/api/v1/accounts/:id/avatar", () =>
      HttpResponse.json(removed ? fixture.empty : fixture.uploaded),
    ),
    http.delete("*/api/v1/me/avatar", ({ request }) => {
      expect(new URL(request.url).searchParams.get("expectedAvatarId")).toBe(
        fixture.uploaded.id,
      );
      expect(request.headers.get("Idempotency-Key")).toBeTruthy();
      removed = true;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  const user = userEvent.setup();
  render(<App initialEntries={["/student/profile"]} />);
  await screen.findByRole("img", { name: "头像" });
  const before = document
    .querySelector('[aria-label="个人资料完成度"]')!
    .getAttribute("aria-valuenow");
  await user.click(await screen.findByRole("button", { name: "更换头像" }));
  await user.click(screen.getByRole("button", { name: "清除头像" }));
  await screen.findByText("暂无头像", {});
  await waitFor(() =>
    expect(
      document.querySelector('[aria-label="个人资料完成度"]')!,
    ).toHaveAttribute("aria-valuenow", before!),
  );
});
