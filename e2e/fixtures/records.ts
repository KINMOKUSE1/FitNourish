import { randomUUID } from "node:crypto";
import { expect,type Page } from "@playwright/test";

const base=process.env.E2E_BASE_URL??"http://127.0.0.1:5173";
const headers={Origin:new URL(base).origin,"X-FitNourish-Request":"web"};

export async function api(page:Page,method:string,path:string,data?:object,key?:string){
 return page.request.fetch(new URL(`/api/v1${path}`,base).href,{method,headers:{...headers,...(key?{"Idempotency-Key":key}:{})},data});
}
export const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());

export async function account(page:Page,role:"coach"|"student"){
 const email=`records-${randomUUID()}@example.com`,password="RecordsExample57!";
 expect((await api(page,"POST","/accounts",{email,password,role})).status()).toBe(201);
 expect((await api(page,"POST","/sessions",{email,password,remember:false})).status()).toBe(200);
 return (await api(page,"GET","/me")).json();
}
