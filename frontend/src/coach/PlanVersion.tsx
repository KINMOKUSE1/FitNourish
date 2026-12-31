import {useState} from "react";
import {Link} from "react-router";
import {ArrowLeft,MoreHorizontal,CalendarDays,Dumbbell,Utensils} from "lucide-react";
import {Button} from "../../preview/ui/button";
import {Badge} from "../../preview/ui/badge";
import {Sheet,SheetContent,SheetHeader,SheetTitle,SheetDescription} from "../../preview/ui/sheet";
import {Table,TableHeader,TableHead,TableBody,TableRow,TableCell} from "../../preview/ui/table";
import {VersionActions} from "../plans/VersionActions";
import {businessToday,type Version} from "../plans/types";
import {formatted} from "../plans/nutrition-types";
export function CoachPlanVersion({version:v,reload,denied}:{version:Version,reload:()=>Promise<unknown>,denied:(error:unknown)=>void}){
 const [chosen,choose]=useState(""),[actions,setActions]=useState(false);
 const dates=Array.from(new Set(v.kind==="training"?v.workouts.map(w=>w.day):v.days.map(d=>d.day))).sort();
 const date=dates.includes(chosen)?chosen:dates.includes(businessToday())?businessToday():dates[0];
 const rel=new URLSearchParams({relationshipId:v.relationshipId});
 const student="/coach/students/"+v.studentId;
 return <section className="plan-version-workspace">
 <Link className="inline-flex items-center gap-2 text-xs text-muted-foreground mb-5" to={student+"/plans?"+rel}><ArrowLeft size={14} aria-hidden="true"/>学员计划</Link>
 <header className="plan-version-header"><div><div className="flex items-center gap-2 mb-2"><Badge variant="outline">{v.kind==="training"?"训练":"营养"}</Badge><span className="text-xs text-muted-foreground">{v.start} — {v.end}</span></div><h1>{v.name}</h1></div><Button variant="outline" onClick={()=>setActions(true)}><MoreHorizontal aria-hidden="true"/>调整计划</Button></header>
 <div className="version-date-layout"><nav aria-label="计划日期"><h2><CalendarDays size={15} aria-hidden="true"/>安排日期</h2>{dates.map(d=><button type="button" key={d} aria-pressed={date===d} onClick={()=>choose(d)}><span>{d.slice(5)}</span><small>周{"日一二三四五六"[new Date(d+"T00:00:00Z").getUTCDay()]}</small></button>)}</nav>
 <div className="version-day">
 {v.kind==="training"?v.workouts.filter(w=>w.day===date).map(w=><article className="version-session" key={w.id}><header><Dumbbell size={18} aria-hidden="true"/><h2>{w.title}</h2><span>{w.exercises.length} 动作 · {w.exercises.reduce((s,e)=>s+e.sets.length,0)} 组</span></header>
 <Table><TableHeader><TableRow><TableHead>动作</TableHead><TableHead>组次</TableHead><TableHead>重量 (kg)</TableHead><TableHead>次数 / 时长</TableHead><TableHead>休息 (秒)</TableHead></TableRow></TableHeader><TableBody>
 {w.exercises.flatMap(ex=>ex.sets.map((s,i)=><TableRow key={s.id}><TableCell className="font-medium">{i===0?ex.name:""}</TableCell><TableCell className="text-muted-foreground">{s.setNo}</TableCell><TableCell>{s.kg??"—"}</TableCell><TableCell>{s.reps!=null?s.reps+" 次":s.seconds!=null?s.seconds+" 秒":"—"}</TableCell><TableCell className="text-muted-foreground">{s.restSeconds}</TableCell></TableRow>))}
 </TableBody></Table></article>):v.days.filter(d=>d.day===date).map(d=><article className="version-session" key={d.id}><header><Utensils size={18} aria-hidden="true"/><h2>{d.day}</h2><span>目标 {formatted(d.targets.energyKcal,true)} kcal</span></header>
 <Table><TableHeader><TableRow><TableHead>餐次</TableHead><TableHead>食物</TableHead><TableHead>份量 (g)</TableHead><TableHead>能量 (kcal)</TableHead></TableRow></TableHeader><TableBody>{d.meals.flatMap(m=>m.items.map((item,i)=><TableRow key={item.id}><TableCell className="font-medium">{i===0?m.name:""}</TableCell><TableCell>{item.name}</TableCell><TableCell>{item.grams}</TableCell><TableCell>{formatted(item.planned.energyKcal,true)}</TableCell></TableRow>))}</TableBody></Table>
 </article>)}
 {!dates.length&&<p className="p-8 text-sm text-muted-foreground">此版本没有安排</p>}
 <details className="version-snapshot"><summary>交付时资料</summary><div><span>{v.profileSnapshot.basic.displayName||"学员"}</span>{v.profileSnapshot.basic.weightKg!=null&&<span>{v.profileSnapshot.basic.weightKg} kg</span>}<span>{v.profileSnapshot.goal.primaryGoal}</span></div></details>
 </div></div>
 <Sheet open={actions} onOpenChange={setActions}><SheetContent className="desk version-action-sheet sm:max-w-xl"><SheetHeader><SheetTitle>调整计划</SheetTitle><SheetDescription className="sr-only">复制或停止当前版本安排</SheetDescription></SheetHeader><div className="overflow-y-auto px-6 pb-6"><VersionActions version={v} reload={reload} denied={denied}/></div></SheetContent></Sheet>
 </section>;
}
