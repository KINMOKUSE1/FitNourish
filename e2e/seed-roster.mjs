// Local fictional accounts only. Every row goes through registration,
// invitation, acceptance, profile update and the coach's read endpoint.
import { request } from "@playwright/test";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const origin = "http://127.0.0.78:5178";
const { accounts } = JSON.parse(
  await readFile(new URL("../.local/demo.json", import.meta.url)),
);
const client = () =>
  request.newContext({
    baseURL: origin + "/api/v1/",
    extraHTTPHeaders: { Origin: origin, "X-FitNourish-Request": "web" },
  });
async function call(session, path, data, method = data ? "POST" : "GET") {
  const response = await session.fetch(path, {
    method,
    data,
    failOnStatusCode: true,
    headers: { "Idempotency-Key": crypto.randomUUID() },
  });
  return response.json();
}

const students = [
  ["林知夏", "完成第一次 10 公里路跑，长距离训练日也能按时吃好三餐"],
  ["陈昊", "增加上肢力量，把引体向上从 3 次提高到 8 次"],
  ["许安宁", "恢复每周三次训练的节奏，减少出差时漏吃早餐的情况"],
  ["周屿", "改善深蹲稳定性，保持目前的体重"],
  ["唐可欣", "准备春季半程马拉松，找到适合自己的赛前早餐"],
  ["梁一帆", "增肌，学会在食堂搭配一日三餐"],
  ["苏晴", "下班后在家练习力量，周末能轻松走完全程徒步路线"],
  ["陆明远", "提升硬拉力量，记录训练前后的饮食和体感"],
  ["江然", "保持规律运动，适应轮班期间的用餐时间"],
  ["张嘉树", "提高攀岩时的握力和核心稳定性"],
  ["罗思雨", "第一次系统训练，先熟悉基础动作和饮食记录"],
  ["何子航", "备战篮球联赛，提高连续冲刺能力"],
  ["温语", "调整晚餐时间，逐步恢复晨跑习惯"],
  ["沈亦辰", "保持力量水平，改善周末长距离骑行时的补给"],
  ["朱澄", "提高游泳耐力，稳定每周的训练频率"],
  ["余悦", "逐步适应自由重量训练，学会记录每天的饮食"],
  ["郭凯", "在出差期间维持训练习惯，尝试酒店健身房的器械"],
  ["韩晓东", "提升网球场上的移动速度"],
  ["叶晚", "在家完成全身力量训练"],
  ["廖哲", "准备第一次越野跑，练习爬坡和下坡控制"],
  ["陶然", "保持体重，提升每周羽毛球训练的质量"],
  ["王晓棠", "了解日常饮食结构，建立运动习惯"],
  ["马文轩", "增加卧推重量，改善动作控制"],
  ["白露", "提高骑行耐力，安排好长距离骑行日的加餐"],
  ["范嘉", "保持每周两次游泳和两次力量训练"],
  ["夏安", ""],
  ["", "规律记录饮食"],
];
const coach = await client();
await call(coach, "sessions", { ...accounts.coachA, remember: false });
const before = await call(coach, "relationships");
assert.equal(
  before.items.length,
  1,
  "Use a fresh shadcn demo with one student",
);
for (const [i, [displayName, primaryGoal]] of [
  ...students.entries(),
].reverse()) {
  const session = await client();
  const login = {
    email: "roster-" + crypto.randomUUID() + "@example.com",
    password: "Demo!" + crypto.randomUUID(),
  };
  await call(session, "accounts", { ...login, role: "student" });
  const { id } = await call(session, "sessions", { ...login, remember: false });
  const invitation = await call(coach, "invitations", {
    expiresAt: new Date(Date.now() + 86400000).toISOString(),
  });
  const relation = await call(session, "invitations/accept", {
    code: invitation.code,
    expectedRelationshipId: null,
  });
  const trainingGap = [1, 4, 8, 12, 15, 20].includes(i),
    dietGap = [2, 4, 6, 9, 14, 17, 23].includes(i);
  const profile = await call(
    session,
    "me/profile",
    {
      revision: 0,
      basic: {
        displayName: displayName || null,
        birthDate: "1997-06-12",
        sex: "undisclosed",
        heightCm: 170,
        weightKg: 65,
      },
      goal: { primaryGoal: primaryGoal || null },
      training: {
        experience: ["intermediate", "beginner", "beginner", "advanced"][i % 4],
        activityLevel: "light",
        daysPerWeek: 3,
        sessionMinutes: 45,
        location: trainingGap ? null : "健身房",
      },
      diet: {
        dietType: "普通饮食",
        mealsPerDay: dietGap ? null : 3,
        allergies: "none",
      },
      health: { status: "none" },
    },
    "PATCH",
  );
  const visible = await call(
    coach,
    "students/" + id + "/profile?relationshipId=" + relation.id,
  );
  assert.equal(visible.basic.displayName, displayName || null);
  assert.deepEqual(visible.readiness, profile.readiness);
  assert.equal(
    visible.readiness.training.ready,
    !!(displayName && primaryGoal && !trainingGap),
  );
  assert.equal(
    visible.readiness.nutrition.ready,
    !!(displayName && primaryGoal && !dietGap),
  );
  await session.dispose();
  console.log("Checked", students.length - i, "of", students.length);
}
await coach.dispose();
