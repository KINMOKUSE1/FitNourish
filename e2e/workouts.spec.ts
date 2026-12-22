import { randomUUID } from "node:crypto";
import { test,expect } from "@playwright/test";
import { provisionAdministrator } from "./fixtures/admin.js";
import { api,today,account } from "./fixtures/records.js";

test("手机计划三组录两组可刷新续练，部分结束760kg，并可无计划自主记录",async({page,browser},info)=>{
 test.setTimeout(90000);await page.setViewportSize({width:390,height:844});const student=await account(page,"student");
 const coachContext=await browser.newContext();const adminContext=await browser.newContext();
 try{
  const coach=await coachContext.newPage();await account(coach,"coach");
  expect((await api(coach,"PUT","/me/coach-profile",{displayName:"逐组教练",introduction:"课程验收"})).status()).toBe(200);
  const profile=await api(page,"PATCH","/me/profile",{revision:0,basic:{displayName:"逐组学员",birthDate:"2000-01-01",sex:"female",heightCm:168,weightKg:80},goal:{primaryGoal:"提升体能"},training:{experience:"beginner",daysPerWeek:3,sessionMinutes:45,location:"gym",activityLevel:"light"},health:{status:"none"}});expect(profile.status()).toBe(200);
  const invitation=await (await api(coach,"POST","/invitations",{expiresAt:new Date(Date.now()+86400000).toISOString()})).json();
  const relationship=await (await api(page,"POST","/invitations/accept",{code:invitation.code,expectedRelationshipId:null},randomUUID())).json();
  const admin=await adminContext.newPage();const owner=provisionAdministrator();expect((await api(admin,"POST","/sessions",{email:owner.email,password:owner.password,remember:false})).status()).toBe(200);
  const name=`逐组动作-${randomUUID()}`;const exercise=await (await api(admin,"POST","/admin/library/exercises",{name,bodyPart:"腿",equipment:"杠铃",measureKind:"weighted_reps",instructions:"教学虚构动作，按自身能力记录。",isDemo:true})).json();
  const draft=await (await api(coach,"POST",`/students/${student.id}/drafts`,{kind:"training",relationshipId:relationship.id,name:"手机逐组课",startsOn:today(),endsOn:today(),content:{sessions:[{day:today(),title:"三组训练",exercises:[{exerciseVersionId:exercise.versionId,sets:[{kg:40,reps:10,restSeconds:60},{kg:45,reps:8,restSeconds:60},{kg:45,reps:8,restSeconds:60}]}]}]}})).json();
  const preview=await (await api(coach,"POST",`/drafts/${draft.id}/preview`,{draftRevision:1,effectiveFrom:today()})).json();expect(preview.previewId).toBeTruthy();
  expect((await api(coach,"POST",`/drafts/${draft.id}/deliver`,{draftRevision:1,previewId:preview.previewId},randomUUID())).status()).toBe(201);
  await page.goto("/student/calendar");await page.getByRole("button",{name:"开始这次训练"}).click();await expect(page).toHaveURL(/\/student\/workouts\/[a-f0-9-]+$/);
  const group1=page.getByRole("group",{name:"第 1 组"});await expect(group1.getByLabel("实际重量（kg）")).toBeEmpty();
  let failed=false;const keys:(string|undefined)[]=[];
  await page.route("**/api/v1/workouts/*/exercises/1/sets/1",async route=>{if(route.request().method()==="PUT"){keys.push(route.request().headers()["idempotency-key"]);if(!failed){failed=true;await route.abort("connectionfailed");return;}}await route.continue();});
  await group1.getByLabel("实际重量（kg）").fill("40");await group1.getByLabel("实际次数").fill("10");await group1.getByRole("button",{name:"保存本组"}).click();await expect(group1.getByRole("alert")).toContainText("无法连接服务");
  await group1.getByRole("button",{name:"保存本组"}).click();await expect(page.getByText(/已保存 1 \/ 3 组/)).toBeVisible();expect(keys[0]).toBeTruthy();expect(keys[1]).toBe(keys[0]);
  await page.getByRole("button",{name:"跳过休息"}).click();
  const group2=page.getByRole("group",{name:"第 2 组"});await group2.getByLabel("实际重量（kg）").fill("45");await group2.getByLabel("实际次数").fill("8");await group2.getByRole("button",{name:"保存本组"}).click();await expect(page.getByText(/实际容量 760 kg/)).toBeVisible();
  await page.reload();await expect(page.getByRole("group",{name:"第 1 组"}).getByLabel("实际重量（kg）")).toHaveValue("40");await expect(page.getByRole("group",{name:"第 3 组"}).getByLabel("实际重量（kg）")).toBeEmpty();
  await page.getByRole("button",{name:"部分结束",exact:true}).click();await expect(page.getByText("状态：部分结束",{exact:true})).toBeVisible();
  await page.screenshot({path:info.outputPath("student-partial-workout-390.png"),fullPage:true});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByRole("link",{name:"返回日历"}).click();await expect(page.getByRole("link",{name:"打开或续练"})).toBeVisible();
  expect((await api(page,"POST",`/relationships/${relationship.id}/end`,{confirm:true})).status()).toBe(204);
  await page.goto("/student/workouts/new");await page.getByLabel("搜索动作名称").fill(name);await page.getByRole("button",{name:"查询动作",exact:true}).click();await page.getByLabel("选择训练动作").selectOption(exercise.versionId);await page.getByRole("button",{name:"添加这个动作"}).click();await page.getByLabel("本次记录组数").fill("1");await page.getByRole("button",{name:"开始自主训练",exact:true}).click();
  await expect(page.getByText(/上次同动作/)).toContainText("40 kg");const own=page.getByRole("group",{name:"第 1 组"});await own.getByLabel("实际重量（kg）").fill("35");await own.getByLabel("实际次数").fill("12");await own.getByRole("button",{name:"保存本组"}).click();await page.getByRole("button",{name:"完整结束",exact:true}).click();await expect(page.getByText("状态：完整结束",{exact:true})).toBeVisible();await expect(page.getByText(/实际容量 420 kg/)).toBeVisible();
  await page.getByRole("link",{name:"返回日历"}).click();await expect(page.getByRole("region",{name:"按实际日期查看的训练记录"})).toContainText("420 kg");
 }finally{await coachContext.close();await adminContext.close();}
});
