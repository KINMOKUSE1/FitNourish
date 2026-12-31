import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { provisionAdministrator } from "./fixtures/admin.js";
import { api, today, account } from "./fixtures/records.js";

test("双端训练饮食反馈与私聊分别未读，断网重试不重复，解绑旧页面禁止发送",async({page,browser},info)=>{
 test.setTimeout(90000);await page.setViewportSize({width:1440,height:900});
 const studentContext=await browser.newContext({viewport:{width:390,height:844}});const adminContext=await browser.newContext();
 try{
  await account(page,"coach");expect((await api(page,"PUT","/me/coach-profile",{displayName:"消息教练",introduction:"沟通验收"})).status()).toBe(200);
  const student=await studentContext.newPage();const identity=await account(student,"student");
  expect((await api(student,"PATCH","/me/profile",{revision:0,basic:{displayName:"消息学员",birthDate:"2000-01-01",sex:"female",heightCm:168,weightKg:80},goal:{primaryGoal:"提升体能"},training:{experience:"beginner",daysPerWeek:3,sessionMinutes:45,location:"gym",activityLevel:"light"},diet:{dietType:"普通饮食",mealsPerDay:3,allergies:"none"},health:{status:"none"}})).status()).toBe(200);
  const invite=await(await api(page,"POST","/invitations",{expiresAt:new Date(Date.now()+86400000).toISOString()})).json();const relation=await(await api(student,"POST","/invitations/accept",{code:invite.code,expectedRelationshipId:null},randomUUID())).json();
  const admin=await adminContext.newPage();const owner=provisionAdministrator();expect((await api(admin,"POST","/sessions",{email:owner.email,password:owner.password,remember:false})).status()).toBe(200);
  const exercise=await(await api(admin,"POST","/admin/library/exercises",{name:`反馈动作-${randomUUID()}`,measureKind:"weighted_reps",bodyPart:"腿部",equipment:"杠铃",instructions:"虚构教学动作",isDemo:true})).json();
  const food=await(await api(admin,"POST","/admin/library/foods",{name:`反馈食物-${randomUUID()}`,category:"谷物",state:"cooked",unit:"per_100g",source:"虚构教学数据",energyKcal:120,proteinG:5,fatG:4,carbohydrateG:16,isDemo:true})).json();
  let workoutId="",mealId="";
  for(const kind of ["training","nutrition"] as const){
   const content=kind==="training"?{sessions:[{day:today(),title:"反馈训练",exercises:[{exerciseVersionId:exercise.versionId,sets:[{kg:40,reps:10}]}]}]}:{days:[{day:today(),targets:{energyKcal:300,proteinG:20,fatG:10,carbohydrateG:50},meals:[{name:"早餐",items:[{foodVersionId:food.versionId,grams:200}]}]}]};
   const draft=await(await api(page,"POST",`/students/${identity.id}/drafts`,{kind,relationshipId:relation.id,name:"反馈计划",startsOn:today(),endsOn:today(),content})).json();const preview=await(await api(page,"POST",`/drafts/${draft.id}/preview`,{draftRevision:1,effectiveFrom:today()})).json();const response=await api(page,"POST",`/drafts/${draft.id}/deliver`,{draftRevision:1,previewId:preview.previewId},randomUUID());expect(response.status()).toBe(201);const version=await response.json();
   if(kind==="training")workoutId=(await(await api(student,"POST","/workouts",{slotId:version.workouts[0].id,performedOn:today()},randomUUID())).json()).id;
   else{mealId=randomUUID();expect((await api(student,"PUT",`/meals/${mealId}`,{revision:0,mealSlotId:version.days[0].meals[0].id,eatenOn:today(),name:"早餐",status:"recorded",items:[{foodVersionId:food.versionId,grams:150}]},randomUUID())).status()).toBe(200);}
  }
  await page.goto(`/coach/workouts/${workoutId}`);await page.getByRole("button",{name:"展开记录反馈",exact:true}).click();await page.getByLabel("消息内容").fill("训练反馈：动作感觉如何？");await page.getByRole("button",{name:"发送消息",exact:true}).click();await expect(page.getByRole("list",{name:"消息记录"}).getByText("训练反馈：动作感觉如何？",{exact:true})).toBeVisible();
  await page.goto(`/coach/students/${identity.id}/profile?relationshipId=${relation.id}`);await page.getByRole("button",{name:"打开私聊",exact:true}).click();await expect(page).toHaveURL(/\/coach\/conversations\//);const privatePath=new URL(page.url()).pathname;
  await page.getByLabel("消息内容").fill("独立私聊请明天回复");await page.getByRole("button",{name:"发送消息",exact:true}).click();await expect(page.getByRole("list",{name:"消息记录"}).getByText("独立私聊请明天回复",{exact:true})).toBeVisible();
  await student.goto(`/student/workouts/${workoutId}?feedback=1`);await expect(student.getByText("训练反馈：动作感觉如何？",{exact:true})).toBeVisible();
  await student.goto("/student/messages");await expect(student.getByRole("region",{name:"私聊消息"})).toContainText("未读 1");
  await page.goto(`/coach/students/${identity.id}/nutrition?day=${today()}&relationshipId=${relation.id}`);await page.getByRole("button",{name:"展开记录反馈",exact:true}).click();await page.getByLabel("消息内容").fill("饮食反馈：请核对克数");await page.getByRole("button",{name:"发送消息",exact:true}).click();
  await student.goto(`/student/nutrition?day=${today()}`);await student.getByRole("button",{name:"展开记录反馈",exact:true}).click();await expect(student.getByText("饮食反馈：请核对克数",{exact:true})).toBeVisible();
  let dropped=false;const ids:string[]=[];await student.route("**/api/v1/conversations/*/messages",async route=>{if(route.request().method()==="POST"){ids.push(route.request().postDataJSON().clientMessageId);if(!dropped){dropped=true;await route.abort("connectionfailed");return;}}await route.continue();});
  await student.getByLabel("消息内容").fill("实际是150克");await student.getByRole("button",{name:"发送消息",exact:true}).click();await expect(student.getByRole("alert")).toContainText("无法连接服务");await expect(student.getByLabel("消息内容")).toHaveValue("实际是150克");await student.getByRole("button",{name:"发送消息",exact:true}).click();await expect(student.getByRole("list",{name:"消息记录"}).getByText("实际是150克",{exact:true})).toBeVisible();expect(ids[0]).toBe(ids[1]);
  await expect(page.getByText("实际是150克",{exact:true})).toBeVisible({timeout:10000});
  await student.screenshot({path:info.outputPath("student-meal-feedback-390.png"),fullPage:true});expect(await student.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  student.once("dialog",dialog=>dialog.accept());await student.getByRole("button",{name:"删除这餐记录",exact:true}).click();await expect(student.getByText("尚无实际摄入记录，不能按零计算。",{exact:true})).toBeVisible();
  await student.goto("/student/messages");await student.getByRole("link",{name:"饮食反馈：记录已移除",exact:true}).click();await expect(student.getByText("记录已移除，已有反馈保留。",{exact:true})).toBeVisible();await expect(student.getByText("实际是150克",{exact:true})).toBeVisible();
  await page.goto(privatePath);await page.getByLabel("消息内容").fill("解绑前未发送");expect((await api(student,"POST",`/relationships/${relation.id}/end`,{confirm:true})).status()).toBe(204);
  expect((await api(page,"POST",`${privatePath.replace('/coach','')}/messages`,{clientMessageId:randomUUID(),body:"旧页面直接请求"})).status()).toBe(409);
  await page.getByRole("button",{name:"刷新消息",exact:true}).click();await expect(page.getByText("关系已结束，此会话只读。",{exact:true})).toBeVisible();await expect(page.getByRole("button",{name:"发送消息",exact:true})).toBeDisabled();
  await student.goto(`/student/workouts/${workoutId}`);student.once("dialog",dialog=>dialog.accept());await student.getByRole("button",{name:"删除这次误录",exact:true}).click();await expect(student).toHaveURL(/\/student\/workouts$/);expect((await api(student,"GET",`/workouts/${workoutId}`)).status()).toBe(404);
 }finally{await studentContext.close();await adminContext.close();}
});
