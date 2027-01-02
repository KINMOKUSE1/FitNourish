import {useState} from "react";
import {Dumbbell,Utensils,HeartPulse,Target,ClipboardList,NotebookPen,MessageSquareText,Check} from "lucide-react";
import {Button} from "../../preview/ui/button";
import {Badge} from "../../preview/ui/badge";
import {Sheet,SheetContent,SheetHeader,SheetTitle,SheetDescription} from "../../preview/ui/sheet";
import {fields,titles,type Step,type Profile} from "../profiles/fields";
import {ProfileAdvice} from "../profiles/Advice";
import {NoteSheet} from "./NoteSheet";
import {OpenConversation} from "../messages/Entry";
import {Avatar} from "../avatars/Avatar";
const icons={basic:ClipboardList,goal:Target,training:Dumbbell,diet:Utensils,health:HeartPulse};
export function StudentProfile({profile,studentId,onUnavailable}:{profile:Profile,studentId:string,onUnavailable:(error:unknown)=>void}){
 const [advice,setAdvice]=useState(false),[note,setNote]=useState(false);
 const relation=profile.relationshipId||undefined;
 const format=(step:Step,name:string,value:unknown)=>{
 const f=fields[step].find(f=>f.name===name);
 const one=(x:unknown)=>f?.options?.find(([key])=>key===x)?.[1]??String(x);
 return Array.isArray(value)?value.map(one).join("、"):one(value);
 };
 return <section className="student-profile-dashboard">
 <div className="profile-page-heading"><h1>学员档案</h1>{relation&&<div className="flex items-center gap-2"><Button variant="ghost" size="sm" onClick={()=>setNote(true)}><NotebookPen size={15} aria-hidden="true"/>私人备注</Button><Button variant="outline" size="sm" onClick={()=>setAdvice(true)}><MessageSquareText size={15} aria-hidden="true"/>修改建议</Button><OpenConversation relationshipId={relation}/></div>}</div>
 <div className="student-profile-layout">
 <aside className="student-identity">
 <div className="identity-portrait"><Avatar accountId={studentId} compact/></div>
 <h2>{profile.basic.displayName||"未填姓名"}</h2>
 <div className="identity-stats">{[["heightCm","身高","cm"],["weightKg","体重","kg"]].map(([key,label,unit])=>{const value=profile.basic[key as keyof typeof profile.basic];return <div key={key}><span>{label}</span><strong>{value??"—"}{value!=null&&<small>{unit}</small>}</strong></div>})}</div>
 <div className="identity-goal"><Target size={16} aria-hidden="true"/><span>{profile.goal.primaryGoal||"尚未填写主要目标"}</span></div>
 <div className="profile-readiness">{(["training","nutrition"] as const).map(kind=>{
 const state=profile.readiness[kind],Icon=kind==="training"?Dumbbell:Utensils;
 return <section key={kind}><div className="flex items-center gap-2"><Icon size={15} aria-hidden="true"/><h3>{kind==="training"?"训练资料":"营养资料"}</h3>{state.ready?<Check className="ml-auto" size={14} aria-label="已齐全"/>:<Badge variant="outline" className="ml-auto text-[10px]">缺 {state.missingFields.length} 项</Badge>}</div>

 {!state.ready&&<div className="mt-3 flex flex-wrap gap-1.5">{state.missingFields.map(f=><span className="missing-field" key={f.label}>{f.label}</span>)}</div>}
 </section>})}</div>
 </aside>
 <div className="student-detail-grid">
 {([["training","basic"],["diet","goal","health"]] as Step[][]).map((column,index)=><div className="student-detail-column" key={index}>
 {column.map(step=>{
 const Icon=icons[step],items=fields[step].filter(f=>f.name!=="displayName"&&!(step==="basic"&&["heightCm","weightKg"].includes(f.name)));
 const values=profile[step] as Record<string,unknown>;
 const filled=items.filter(f=>values[f.name]!=null&&values[f.name]!==""&&(!Array.isArray(values[f.name])||(values[f.name] as unknown[]).length>0));
 const absent=items.filter(f=>!filled.includes(f));
 return <section className={"student-detail-block "+(step==="health"?"student-health":"")} key={step}>
 <h2><Icon size={17} aria-hidden="true"/>{titles[step]}</h2>
 {filled.length?<dl>{filled.map(f=><div key={f.name}><dt>{f.label.replace(/，?选填/g,"")}</dt><dd>{format(step,f.name,values[f.name])}</dd></div>)}</dl>:<p className="detail-unfilled">尚未填写</p>}
 {absent.length>0&&<details className="profile-optional"><summary>{absent.length} 项未填写</summary><div className="flex flex-wrap gap-2 pt-3">{absent.map(f=><span key={f.name}>{f.label.replace(/，?选填/g,"")}</span>)}</div></details>}
 </section>})}
 </div>)}
 </div></div>
 <Sheet open={advice} onOpenChange={setAdvice}><SheetContent className="desk profile-advice-sheet sm:max-w-lg"><SheetHeader><SheetTitle>档案修改建议</SheetTitle><SheetDescription className="sr-only">给当前学员的档案建议</SheetDescription></SheetHeader><div className="overflow-y-auto px-6 pb-6">{relation&&<ProfileAdvice studentId={studentId} relationshipId={relation} onUnavailable={onUnavailable} compact/>}</div></SheetContent></Sheet>
 <NoteSheet relationshipId={note&&relation?relation:null} close={()=>setNote(false)}/>
 </section>;
}
