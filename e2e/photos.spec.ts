import { randomUUID } from "node:crypto";
import { test,expect,type Page } from "@playwright/test";
const base=process.env.E2E_BASE_URL??"http://127.0.0.1:5173";
const headers={Origin:new URL(base).origin,"X-FitNourish-Request":"web"};
async function api(page:Page,method:string,path:string,data?:object){return page.request.fetch(new URL(`/api/v1${path}`,base).href,{method,headers,data});}
async function account(page:Page,role:"coach"|"student"){
 const email=`photo-${randomUUID()}@example.com`,password="PhotoExample62!";
 expect((await api(page,"POST","/accounts",{email,password,role})).status()).toBe(201);
 expect((await api(page,"POST","/sessions",{email,password,remember:false})).status()).toBe(200);
 if(role==="coach")expect((await api(page,"PUT","/me/coach-profile",{displayName:"照片演示教练",introduction:"授权验证"})).status()).toBe(200);
 return (await api(page,"GET","/me")).json();
}
async function connect(coach:Page,student:Page){
 const response=await api(coach,"POST","/invitations",{expiresAt:new Date(Date.now()+86400000).toISOString()});expect(response.status()).toBe(201);const invitation=await response.json();
 const result=await student.request.post(new URL("/api/v1/invitations/accept",base).href,{headers:{...headers,"Idempotency-Key":randomUUID()},data:{code:invitation.code,expectedRelationshipId:null}});
 expect(result.status()).toBe(201);return result.json();
}
const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
function earlier(){const day=new Date(today()+"T12:00:00Z");day.setUTCDate(day.getUTCDate()-7);return day.toISOString().slice(0,10);}

test("手机上传同角度两日照片，单张分享撤回、解绑和直链都重新检查权限",async({page,browser},info)=>{
 test.setTimeout(60000);
 const coachContext=await browser.newContext({viewport:{width:1440,height:900}});
 try{
  const coach=await coachContext.newPage();const student=await account(page,"student");await account(coach,"coach");const relation=await connect(coach,page);
  let dropped=false;const retryKeys:(string|undefined)[]=[];
  await page.route("**/api/v1/students/*/photos",async route=>{
    if(route.request().method()==="POST"){
      retryKeys.push(route.request().headers()["idempotency-key"]);
      if(!dropped){dropped=true;await route.abort("connectionfailed");return;}
    }
    await route.continue();
  });
  await page.setViewportSize({width:390,height:844});await page.goto("/student/photos");
  await page.getByLabel("拍摄日期").fill(earlier());await page.getByLabel("照片文件").setInputFiles("fixtures/progress.png");await page.getByRole("button",{name:"保存照片",exact:true}).click();
  await expect(page.getByRole("alert")).toContainText("无法连接服务");await page.getByRole("button",{name:"保存照片",exact:true}).click();
  expect(retryKeys).toHaveLength(2);expect(retryKeys[0]).toBeTruthy();expect(retryKeys[1]).toBe(retryKeys[0]);
  await expect(page.getByRole("status").filter({hasText:"照片已保存"})).toBeVisible();
  await page.getByLabel("拍摄日期").fill(today());await page.getByRole("button",{name:"保存照片",exact:true}).click();
  await expect(page.getByRole("button",{name:"撤回当前教练授权"})).toHaveCount(1);
  await expect(page.getByRole("button",{name:"授权给当前教练",exact:true})).toHaveCount(1);
  await page.getByLabel("较早日期").fill(earlier());await page.getByLabel("较晚日期").fill(today());
  await expect(page.getByRole("img")).toHaveCount(2);
  await page.getByLabel("比较角度").selectOption("back");await expect(page.getByText("此日期暂无背面照片",{exact:true})).toHaveCount(2);
  await page.getByLabel("比较角度").selectOption("front");
  const photos=await (await api(page,"GET",`/students/${student.id}/photos`)).json();const old=photos.items.find((p:{takenOn:string})=>p.takenOn===earlier());
  const path=`/photos/${old.id}/content`;
  for(const variant of ["original","thumbnail"])expect((await api(coach,"GET",`${path}?variant=${variant}`)).status()).toBe(404);
  await page.getByRole("button",{name:"授权给当前教练",exact:true}).click();await expect(page.getByRole("button",{name:"撤回当前教练授权"})).toHaveCount(2);
  for(const variant of ["original","thumbnail"])expect((await api(coach,"GET",`${path}?variant=${variant}`)).status()).toBe(200);
  await coach.goto(`/coach/students/${student.id}/photos?relationshipId=${relation.id}`);
  await coach.getByLabel("较早日期").fill(earlier());await coach.getByLabel("较晚日期").fill(today());await expect(coach.getByRole("img")).toHaveCount(2);
  await coach.screenshot({path:info.outputPath("coach-photo-comparison-1440.png"),fullPage:true});
  const row=page.getByRole("listitem").filter({hasText:earlier()});await row.getByRole("button",{name:"撤回当前教练授权"}).click();
  await coach.getByRole("button",{name:"刷新照片"}).click();await expect(coach.getByRole("img")).toHaveCount(1);
  for(const variant of ["original","thumbnail"])expect((await api(coach,"GET",`${path}?variant=${variant}`)).status()).toBe(404);
  await page.screenshot({path:info.outputPath("student-photo-sharing-390.png"),fullPage:true});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  expect((await api(page,"POST",`/relationships/${relation.id}/end`,{confirm:true})).status()).toBe(204);
  await coach.getByRole("button",{name:"刷新照片"}).click();await expect(coach.getByRole("alert")).toContainText("已无权访问");await expect(coach.getByRole("img")).toHaveCount(0);
  page.once("dialog",dialog=>dialog.accept());await row.getByRole("button",{name:"删除照片"}).click();await expect(page.getByRole("listitem").filter({hasText:earlier()})).toHaveCount(0);
  expect((await api(page,"GET",`${path}?variant=original`)).status()).toBe(404);
 }finally{await coachContext.close();}
});
