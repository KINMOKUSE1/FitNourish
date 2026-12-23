import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { createMemoryRouter, RouterProvider } from "react-router";
import { Shell } from "./workspace/Shell";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";

test("学员可从常驻导航进入日历，导航标记当前位置", async () => {
  const router = createMemoryRouter(
    [
      {
        element: <Shell />,
        children: [
          {
            path: "/student/calendar",
            loader: () => ({
              id: "s",
              role: "student",
              email: "s@example.com",
              mustChangePassword: false,
            }),
            element: <h1>日历页面</h1>,
          },
        ],
      },
    ],
    { initialEntries: ["/student/calendar"] },
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  expect(
    await screen.findByRole("heading", { name: "日历页面" }),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: "日历" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(screen.getByRole("link", { name: "今日" })).toHaveAttribute(
    "href",
    "/student",
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "打开菜单" }));
  expect(await screen.findByRole("dialog")).toBeVisible();
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "打开菜单" })).toHaveFocus();
});
