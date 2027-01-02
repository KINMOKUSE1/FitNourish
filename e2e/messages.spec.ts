import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { scenario, draft, deliver } from "./fixtures/scenario.js";
import { api, today } from "./fixtures/records.js";
import { sendMessage } from "./fixtures/ui.js";
test("双端记录评论与私聊各自组织，断网重试不重复，解绑后私聊只读", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(90000);
  const learnerContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
    }),
    adminContext = await browser.newContext();
  try {
    const learner = await learnerContext.newPage(),
      data = await scenario(page, learner, await adminContext.newPage());
    const training = await deliver(page, await draft(page, data, "training")),
      nutrition = await deliver(page, await draft(page, data, "nutrition"));
    const workout = await (
      await api(
        learner,
        "POST",
        "/workouts",
        { slotId: training.workouts[0].id, performedOn: today() },
        randomUUID(),
      )
    ).json();
    const mealId = randomUUID();
    expect(
      (
        await api(
          learner,
          "PUT",
          `/meals/${mealId}`,
          {
            revision: 0,
            mealSlotId: nutrition.days[0].meals[0].id,
            eatenOn: today(),
            name: "早餐",
            status: "recorded",
            items: [{ foodVersionId: data.food.versionId, grams: 150 }],
          },
          randomUUID(),
        )
      ).status(),
    ).toBe(200);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/coach/workouts/${workout.id}`);
    await page
      .getByRole("button", { name: "训练记录评论", exact: true })
      .click();
    await sendMessage(page, "训练后感觉如何？");
    await expect(
      page.getByText("训练后感觉如何？", { exact: true }),
    ).toBeVisible();
    await learner.goto(`/student/workouts/${workout.id}?feedback=1`);
    await expect(
      learner.getByText("训练后感觉如何？", { exact: true }),
    ).toBeVisible();
    await page.goto(
      `/coach/students/${data.student.id}/profile?relationshipId=${data.relation.id}`,
    );
    await page.getByRole("button", { name: "打开私聊", exact: true }).click();
    await sendMessage(page, "本周训练和饮食都方便记录吗？");
    const privateId = new URL(page.url()).pathname.split("/").at(-1)!;
    await learner.goto("/student/messages");
    await expect(
      learner.getByRole("link", { name: /本周训练和饮食都方便记录吗/ }),
    ).toBeVisible();
    await page.goto(
      `/coach/students/${data.student.id}/nutrition?day=${today()}&relationshipId=${data.relation.id}`,
    );
    await page
      .getByRole("button", { name: "饮食记录评论", exact: true })
      .click();
    await sendMessage(page, "请核对早餐份量");
    const mealThread = await (
      await api(learner, "POST", "/conversations", { mealLogId: mealId })
    ).json();
    await learner.goto(
      `/student/nutrition?day=${today()}&feedbackMeal=${mealId}`,
    );
    await expect(
      learner.getByText("请核对早餐份量", { exact: true }),
    ).toBeVisible();
    let dropped = false;
    const ids: string[] = [];
    await learner.route("**/api/v1/conversations/*/messages", async (route) => {
      if (route.request().method() === "POST") {
        ids.push(route.request().postDataJSON().clientMessageId);
        if (!dropped) {
          dropped = true;
          await route.abort("connectionfailed");
          return;
        }
      }
      await route.continue();
    });
    await sendMessage(learner, "实际吃了150克");
    await expect(learner.getByRole("alert")).toContainText("无法连接服务");
    await expect(learner.locator("textarea")).toHaveValue("实际吃了150克");
    await learner
      .getByRole("button", { name: "发送消息", exact: true })
      .click();
    await expect(
      learner.getByText("实际吃了150克", { exact: true }),
    ).toBeVisible();
    expect(ids).toHaveLength(2);
    expect(ids[0]).toBe(ids[1]);
    await expect(page.getByText("实际吃了150克", { exact: true })).toBeVisible({
      timeout: 10000,
    });
    expect(
      await learner.evaluate(
        () => document.documentElement.scrollHeight <= innerHeight + 1,
      ),
    ).toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollHeight <= innerHeight + 1,
      ),
    ).toBe(true);
    await learner.screenshot({
      path: info.outputPath("student-record-comment.png"),
    });
    const meal = await (
      await api(
        learner,
        "GET",
        `/students/${data.student.id}/nutrition-days/${today()}`,
      )
    ).json();
    expect(
      (
        await api(
          learner,
          "DELETE",
          `/meals/${mealId}?revision=${meal.plannedMeals[0].record.revision}`,
          undefined,
          randomUUID(),
        )
      ).status(),
    ).toBe(204);
    await learner.reload();
    await expect(
      learner.getByText("实际吃了150克", { exact: true }),
    ).toBeVisible();
    expect(
      (
        await (
          await api(learner, "GET", `/conversations/${mealThread.id}/messages`)
        ).json()
      ).items.some((m: { body: string }) => m.body === "实际吃了150克"),
    ).toBe(true);
    expect(
      (
        await api(learner, "POST", `/relationships/${data.relation.id}/end`, {
          confirm: true,
        })
      ).status(),
    ).toBe(204);
    await page.goto(`/coach/conversations/${privateId}`);
    await expect(page.getByText("此会话只读", { exact: true })).toBeVisible();
    expect(
      await page.getByRole("button", { name: "发送消息", exact: true }).count(),
    ).toBe(0);
    expect(
      (
        await api(page, "POST", `/conversations/${privateId}/messages`, {
          clientMessageId: randomUUID(),
          body: "结束后的请求",
        })
      ).status(),
    ).toBe(409);
  } finally {
    await learnerContext.close();
    await adminContext.close();
  }
});
