import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";
const base = process.env.E2E_BASE_URL ?? "http://127.0.0.1:5173";
const headers = { Origin: new URL(base).origin, "X-FitNourish-Request": "web" };
const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

function tomorrow(){const value=new Date(today()+"T12:00:00Z");value.setUTCDate(value.getUTCDate()+1);return value.toISOString().slice(0,10);}
async function api(
  page: Page,
  method: string,
  path: string,
  data?: object,
  extra?: Record<string, string>,
) {
  return page.request.fetch(new URL(`/api/v1${path}`, base).href, {
    method,
    data,
    headers: { ...headers, ...extra },
  });
}
async function create(page: Page, role: "coach" | "student") {
  const email = `plan-${randomUUID()}@example.com`,
    password = "PlanPass55!";
  const result = await api(page, "POST", "/accounts", {
    email,
    password,
    role,
  });
  expect(result.status()).toBe(201);
  expect(
    (
      await api(page, "POST", "/sessions", { email, password, remember: false })
    ).status(),
  ).toBe(200);
  return (await result.json()) as { id: string };
}

test("营养缺项拦截、跨日独立复制与交付后实绩为空",async({page,browser},info)=>{
  test.setTimeout(90_000);await page.setViewportSize({width:1440,height:900});await create(page,"coach");
  await api(page,"PUT","/me/coach-profile",{displayName:"营养交付教练",introduction:"功能演示"});
  const context=await browser.newContext({viewport:{width:390,height:844}});
  try{
    const learner=await context.newPage();const student=await create(learner,"student");
    expect((await api(learner,"PATCH","/me/profile",{revision:0,basic:{displayName:"营养学员",birthDate:"2000-01-01",sex:"female",heightCm:168,weightKg:80},goal:{primaryGoal:"提升体能"},training:{activityLevel:"light"},health:{status:"none"}})).status()).toBe(200);
    const invitation=await (await api(page,"POST","/invitations",{expiresAt:new Date(Date.now()+86400000).toISOString()})).json();
    const joined=await api(learner,"POST","/invitations/accept",{code:invitation.code,expectedRelationshipId:null},{"Idempotency-Key":randomUUID()});expect(joined.status()).toBe(201);const relation=await joined.json();
    const {provisionAdministrator}=await import("./fixtures/admin.js");const admin=provisionAdministrator();const adminContext=await browser.newContext();let food;
    try{const owner=await adminContext.newPage();expect((await api(owner,"POST","/sessions",{...admin,remember:false})).status()).toBe(200);const result=await api(owner,"POST","/admin/library/foods",{name:`课程示例食物-${randomUUID()}`,category:"主食",state:"cooked",unit:"per_100g",energyKcal:120,proteinG:5,fatG:4,carbohydrateG:16,source:"虚构教学数据",isDemo:true});expect(result.status()).toBe(201);food=await result.json();}finally{await adminContext.close();}
    await page.goto(`/coach/students/${student.id}/plans?relationshipId=${relation.id}`);await page.getByRole("button",{name:"新建计划"}).click();await page.getByLabel("计划类别").selectOption("nutrition");
    await page.getByLabel("计划名称",{exact:true}).fill("两日营养安排");await page.getByLabel("计划开始日期",{exact:true}).fill(today());await page.getByLabel("计划结束日期",{exact:true}).fill(tomorrow());await page.getByRole("button",{name:"创建营养草稿",exact:true}).click();
    await expect(page.getByRole("heading",{name:"营养计划草稿",exact:true})).toBeVisible();await page.getByRole("button",{name:"添加营养日",exact:true}).click();
    for(const [label,value] of [["每日目标能量（kcal）","300"],["每日目标蛋白质（g）","20"],["每日目标脂肪（g）","10"],["每日目标碳水化合物（g）","50"]])await page.getByLabel(label,{exact:true}).fill(value);
    await page.getByRole("button",{name:"添加餐次",exact:true}).click();await page.getByLabel("餐次名称",{exact:true}).fill("早餐");await page.getByRole("button",{name:"添加食物",exact:true}).click();
    await page.getByLabel("搜索可选食物").fill(food.name);await page.getByRole("button",{name:"搜索食物",exact:true}).click();await page.getByLabel("选择食物",{exact:true}).selectOption(food.versionId);await page.getByLabel("计划克数（g）").fill("200");await page.getByRole("button",{name:"保存草稿",exact:true}).click();
    await expect(page.getByText("草稿已保存，尚未交付。",{exact:true})).toBeVisible();await page.getByRole("button",{name:"预览交付",exact:true}).click();await expect(page.getByRole("alert").filter({hasText:"学员资料尚未齐全"})).toBeVisible();await expect(page.getByRole("button",{name:"确认交付给学员",exact:true})).toHaveCount(0);
    expect((await api(learner,"PATCH","/me/profile",{revision:1,diet:{dietType:"普通饮食",mealsPerDay:3,allergies:"none"}})).status()).toBe(200);
    await page.getByLabel("复制来源日期").selectOption(today());await page.getByLabel("复制目标日期").fill(tomorrow());await page.getByRole("button",{name:"复制营养日到目标日期",exact:true}).click();await expect(page.getByLabel("计划克数（g）")).toHaveCount(2);
    await page.getByRole("button",{name:"展开 / 收起全部"}).click();
    await page.getByLabel("计划克数（g）").nth(1).fill("100");await page.getByRole("button",{name:"保存草稿",exact:true}).click();await expect(page.getByText("草稿已保存，尚未交付。",{exact:true})).toBeVisible();await page.getByRole("button",{name:"预览交付",exact:true}).click();await expect(page.getByText("计划 240 kcal",{exact:true})).toBeVisible();await expect(page.getByText("计划 120 kcal",{exact:true})).toBeVisible();
    await page.screenshot({path:info.outputPath("coach-nutrition-preview-1440.png"),fullPage:true});await page.getByRole("button",{name:"确认交付给学员",exact:true}).click();await expect(page.getByText("计划已交付。已交付内容保持只读。",{exact:true})).toBeVisible();
    await page.getByRole("link", { name: "返回学员计划" }).click();
    await expect(page.getByRole("region", { name: "营养计划" }).getByText("生效中")).toBeVisible();
    await page.getByRole("button", { name: `查看 ${today()} 安排` }).click();
    await expect(page.getByRole("heading", { name: "餐次安排" })).toBeVisible();
    await expect(page.getByText("菜单合计", { exact: false })).toContainText("240");
    // 调整下一期草稿时，已交付的两天对学员保持原样。
    const versions = await api(page,"GET",`/students/${student.id}/plan-versions?relationshipId=${relation.id}`);
    const version = (await versions.json()).items[0];
    const copied = await api(page, "POST", `/plan-versions/${version.id}/copy`,
      {name:"续周饮食", startsOn:tomorrow()}, {"Idempotency-Key":randomUUID()});
    expect(copied.ok()).toBeTruthy();
    const draft = await copied.json();
    await page.reload();
    await page.getByRole("button",{name:/对比并调整重叠/}).click();
    const panel=page.getByRole("dialog",{name:"调整草稿"});
    await panel.getByRole("button",{name:/顺延至/}).click();
    await expect(panel.getByText("与已交付计划无重叠")).toBeVisible();
    const start=panel.getByLabel(/开始日期/);
    const shifted=await start.inputValue();
    await start.fill("");
    await start.fill(tomorrow());
    await expect(panel.getByLabel("安排日期")).toHaveValue(tomorrow());
    await start.fill(shifted);
    await panel.locator("label.entry-day input[type=number]").first().fill("170");
    await expect(panel.getByText(/菜单合计/)).toContainText("204");
    await panel.getByRole("button",{name:"保存草稿",exact:true}).click();
    await expect(panel).toHaveCount(0);
    const saved = await (await api(page, "GET", `/drafts/${draft.id}`)).json();
    expect(saved.revision).toBe(draft.revision+1);
    expect(saved.content.days[0].meals[0].items[0].grams).toBe(170);
    expect(saved.content.days.map((d:{day:string})=>Date.parse(d.day))).toEqual(
      [1,2].map(n=>Date.parse(tomorrow())+n*86400000));
    await learner.goto("/student/calendar");await learner.getByLabel("查看周起始日期").fill(today());await expect(learner.getByText("早餐",{exact:true})).toHaveCount(2);await expect(learner.getByText("尚无实际饮食记录",{exact:true})).toHaveCount(2);expect(await learner.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const calendar=await (await api(learner,"GET",`/students/${student.id}/calendar?from=${today()}&to=${tomorrow()}`)).json();expect(calendar.items.map((item:{nutrition:{planned:{energyKcal:number}}})=>item.nutrition.planned.energyKcal)).toEqual([240,120]);expect(calendar.items.every((item:{actual:unknown})=>item.actual===null)).toBe(true);
    await learner.screenshot({path:info.outputPath("student-nutrition-calendar-390.png"),fullPage:true});
  }finally{await context.close();}
});
test("教练模板编排与同日两次训练交付，学员日历及旧档案快照贯通", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await create(page, "coach");
  await api(page, "PUT", "/me/coach-profile", {
    displayName: "训练交付教练",
    introduction: "功能演示",
  });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  try {
    const learner = await context.newPage();
    const student = await create(learner, "student");
    expect(
      (
        await api(learner, "PATCH", "/me/profile", {
          revision: 0,
          basic: {
            displayName: "训练学员",
            birthDate: "2000-01-01",
            sex: "male",
            heightCm: 175,
            weightKg: 80,
          },
          goal: { primaryGoal: "提升体能" },
          training: {
            experience: "beginner",
            daysPerWeek: 3,
            sessionMinutes: 45,
            location: "家中",
            activityLevel: "light",
          },
          health: { status: "none" },
        })
      ).status(),
    ).toBe(200);
    const invitation = await (
      await api(page, "POST", "/invitations", {
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      })
    ).json();
    const joined = await api(
      learner,
      "POST",
      "/invitations/accept",
      { code: invitation.code, expectedRelationshipId: null },
      { "Idempotency-Key": randomUUID() },
    );
    expect(joined.status()).toBe(201);
    const relation = await joined.json();
    const actions = await (
      await api(
        page,
        "GET",
        `/library/exercises?search=${encodeURIComponent("[示例] 哑铃深蹲")}`,
      )
    ).json();
    // CI starts from an empty database; provision one fictional exercise through the public admin seam if no sample seed is present.
    let action = actions.items[0];
    if (!action) {
      const { provisionAdministrator } = await import("./fixtures/admin.js");
      const admin = provisionAdministrator();
      const adminContext = await browser.newContext();
      try {
        const adminPage = await adminContext.newPage();
        expect(
          (
            await api(adminPage, "POST", "/sessions", {
              ...admin,
              remember: false,
            })
          ).status(),
        ).toBe(200);
        const added = await api(adminPage, "POST", "/admin/library/exercises", {
          name: `[示例] 哑铃深蹲-${randomUUID()}`,
          bodyPart: "腿部",
          equipment: "哑铃",
          measureKind: "weighted_reps",
          instructions: "虚构教学示例，保持动作稳定。",
          isDemo: true,
        });
        expect(added.status()).toBe(201);
        action = await added.json();
      } finally {
        await adminContext.close();
      }
    }
    await page.goto("/coach/templates");
    await expect(
      page.getByRole("heading", { name: "私人训练模板", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "新建模板", exact: true }).click();
    const templateName = `力量模板-${randomUUID()}`;
    await page.getByLabel("模板名称", { exact: true }).fill(templateName);
    await page.getByRole("button", { name: "添加动作", exact: true }).click();
    await page.getByLabel("搜索可选动作").fill(action.name);
    await page.getByRole("button", { name: "搜索动作", exact: true }).click();
    await page.getByLabel("选择动作").selectOption(action.versionId);
    await page.getByLabel("目标重量（kg）").fill("40");
    await page.getByLabel("目标次数", { exact: true }).fill("10");
    await page.getByRole("button", { name: "添加一组", exact: true }).click();
    await page.getByLabel("目标重量（kg）").nth(1).fill("45");
    await page.getByLabel("目标次数", { exact: true }).nth(1).fill("8");
    await page.getByRole("button", { name: "保存模板", exact: true }).click();
    await expect(page.getByText("模板已保存。", { exact: true })).toBeVisible();
    await page.goto(
      `/coach/students/${student.id}/plans?relationshipId=${relation.id}`,
    );
    await page.getByRole("button",{name:"新建计划"}).click();
    await page.getByLabel("计划名称", { exact: true }).fill("本周力量训练");
    await page.getByLabel("计划开始日期", { exact: true }).fill(today());
    await page.getByLabel("计划结束日期", { exact: true }).fill(today());
    await page
      .getByRole("button", { name: "创建训练草稿", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "训练计划草稿", exact: true }),
    ).toBeVisible();
    await page.getByLabel("选择私人模板").selectOption({ label: templateName });
    await page.getByLabel("模板训练日期").fill(today());
    await page
      .getByRole("button", { name: "复制模板到此日期", exact: true })
      .click();
    await expect(
      page.getByText("模板已复制，原模板保持不变。", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "复制模板到此日期", exact: true })
      .click();
    await expect(page.getByLabel("训练名称", { exact: true })).toHaveCount(2);
    await page.getByRole("button",{name:"展开 / 收起全部"}).click();
    await page.getByLabel("训练名称", { exact: true }).nth(0).fill("上午训练");
    await page.getByLabel("训练名称", { exact: true }).nth(1).fill("下午训练");
    await page.getByLabel("目标重量（kg）").nth(0).fill("50");
    await page.getByRole("button", { name: "保存草稿", exact: true }).click();
    await expect(
      page.getByText("草稿已保存，尚未交付。", { exact: true }),
    ).toBeVisible();
    expect(
      (
        await (
          await api(
            learner,
            "GET",
            `/students/${student.id}/calendar?from=${today()}&to=${today()}`,
          )
        ).json()
      ).items,
    ).toHaveLength(0);
    await page.getByRole("button", { name: "预览交付", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "确认交付预览", exact: true }),
    ).toBeVisible();
    expect(
      (
        await (
          await api(
            learner,
            "GET",
            `/students/${student.id}/calendar?from=${today()}&to=${today()}`,
          )
        ).json()
      ).items,
    ).toHaveLength(0);
    await page.screenshot({
      path: info.outputPath("coach-training-preview-1440.png"),
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "确认交付给学员", exact: true })
      .click();
    await expect(
      page.getByText("计划已交付。已交付内容保持只读。", { exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "返回学员计划" }).click();
    await page.getByRole("button", { name: /上午训练，下午训练/ }).click();
    for (const name of ["上午训练", "下午训练"]) {
      await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
    }
    await page.getByRole("button", { name: "交付记录" }).click();
    await expect(page.getByRole("dialog", { name: "交付记录" }).getByRole("link", {name: "查看版本"})).toBeVisible();
    await page.keyboard.press("Escape");
    await learner.goto("/student/calendar");
    await expect(learner.getByText("上午训练", { exact: true })).toBeVisible();
    await expect(learner.getByText("下午训练", { exact: true })).toBeVisible();
    await expect(
      learner.getByText("尚无实际训练记录", { exact: true }),
    ).toHaveCount(2);
    expect(
      await learner.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await learner.screenshot({
      path: info.outputPath("student-training-calendar-390.png"),
      fullPage: true,
    });
    const versions = await (
      await api(learner, "GET", `/students/${student.id}/plan-versions`)
    ).json();
    expect(versions.items).toHaveLength(1);
    const copy = await api(page, "POST", `/plan-versions/${versions.items[0].id}/copy`,
      {name:"下次力量训练",startsOn:tomorrow()}, {"Idempotency-Key":randomUUID()});
    expect(copy.ok()).toBeTruthy();
    const next = await copy.json();
    await page.reload();
    await page.getByRole("button",{name:"调整草稿",exact:true}).click();
    const panel=page.getByRole("dialog",{name:"调整草稿"});
    await expect(panel.getByLabel(/时长/)).toHaveCount(0);
    await panel.getByLabel(/第1组 重量/).fill("55");
    await panel.getByRole("button",{name:/下午训练/}).click();
    await expect(panel.getByLabel(/第1组 重量/)).toHaveValue("40");
    await panel.getByRole("button",{name:"保存草稿",exact:true}).click();
    await expect(panel).toHaveCount(0);
    await page.getByRole("button", {name:`查看 ${tomorrow()} 安排`}).click();
    await expect(page.getByText("学员暂不可见")).toBeVisible();
    await page.getByRole("button",{name:"新建计划"}).click();
    await expect(page.getByLabel("计划开始日期",{exact:true})).toHaveValue(tomorrow());
    await page.keyboard.press("Escape");
    const updated = await (await api(page,"GET",`/drafts/${next.id}`)).json();
    expect(updated.content.sessions[0].exercises[0].sets[0].kg).toBe(55);
    expect(updated.content.sessions[1].exercises[0].sets[0].kg).toBe(40);
    expect(
      (
        await api(learner, "PATCH", "/me/profile", {
          revision: 1,
          basic: { weightKg: 76 },
        })
      ).status(),
    ).toBe(200);
    const frozen = await (
      await api(learner, "GET", `/plan-versions/${versions.items[0].id}`)
    ).json();
    expect(frozen.profileSnapshot.basic.weightKg).toBe(80);
    const templates = await (
      await api(page, "GET", "/workout-templates")
    ).json();
    expect(
      templates.items.find((t: { name: string }) => t.name === templateName)
        .content.exercises[0].sets[0].kg,
    ).toBe(40);
  } finally {
    await context.close();
  }
});
