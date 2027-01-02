import {ArrowLeft,Dumbbell,Check,Clock,Layers,Weight} from "lucide-react";
import {Badge} from "../../preview/ui/badge";
import {Table,TableHeader,TableHead,TableBody,TableRow,TableCell} from "../../preview/ui/table";
import {RecordDiscussion} from "../messages/Entry";
import {statuses} from "../workouts/status";
import type {WorkoutRecord} from "../workouts/WorkoutPage";
type SetValue={kg?:number|null,reps?:number|null,seconds?:number|null};
function setValue(s?:SetValue){return !s?"—":s.kg!=null?s.kg+" kg × "+(s.reps??"—"):s.reps!=null?s.reps+" 次":s.seconds!=null?s.seconds+" 秒":"—"}
export function CoachWorkoutDetail({record}:{record:WorkoutRecord}){
 const summary=record.summary;
 return <section className="workout-detail">
 <div className="mb-5"><button type="button" className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground" onClick={()=>window.history.back()}><ArrowLeft size={14} aria-hidden="true"/>返回训练记录</button></div>
 <div className="workout-detail-heading"><div><p className="mb-2 text-xs text-muted-foreground">{record.performedOn} · {record.slotId?"计划训练":"自主训练"}</p><h1>{record.title}</h1></div><div className="flex items-center gap-3"><Badge variant="outline">{statuses[record.status]}</Badge>{record.canDiscuss&&<RecordDiscussion kind="workout" id={record.id}/>}</div></div>
 <div className="workout-stats">
 <div><Layers size={17} aria-hidden="true"/><span>有效组</span><strong>{summary.savedSets}<small> / {summary.plannedSets??"—"} 组</small></strong></div>
 <div><Weight size={17} aria-hidden="true"/><span>负重容量</span><strong>{summary.volumeKg.toLocaleString("zh-CN")}<small>kg</small></strong></div>
 <div><Dumbbell size={17} aria-hidden="true"/><span>完成次数</span><strong>{summary.totalReps}<small>次</small></strong></div>
 {summary.totalSeconds>0&&<div><Clock size={17} aria-hidden="true"/><span>计时动作</span><strong>{summary.totalSeconds}<small>秒</small></strong></div>}
 </div>
 <div className="workout-exercises">
 {record.exercises.map(ex=>{
 const numbers=Array.from(new Set([...(ex.targetSets||[]),...ex.sets,...(ex.previous?.sets||[])].map(s=>s.setNo))).sort((a,b)=>a-b);
 return <section className="workout-exercise" key={ex.exerciseOrder}>
 <header><span className="exercise-order">{String(ex.exerciseOrder).padStart(2,"0")}</span><h2>{ex.name}</h2><span className="ml-auto text-xs text-muted-foreground">{ex.sets.length} 组</span></header>
 <Table><TableHeader><TableRow><TableHead>组次</TableHead><TableHead>计划目标</TableHead><TableHead>上次{ex.previous&&<span className="ml-2 font-normal">{ex.previous.performedOn}</span>}</TableHead><TableHead>本次完成</TableHead><TableHead><span className="sr-only">记录状态</span></TableHead></TableRow></TableHeader><TableBody>
 {numbers.map(n=>{const actual=ex.sets.find(s=>s.setNo===n);return <TableRow key={n}><TableCell className="text-muted-foreground">{String(n).padStart(2,"0")}</TableCell><TableCell className="text-muted-foreground">{setValue(ex.targetSets?.find(s=>s.setNo===n))}</TableCell><TableCell className="text-muted-foreground">{setValue(ex.previous?.sets.find(s=>s.setNo===n))}</TableCell><TableCell className="font-medium">{setValue(actual)}</TableCell><TableCell>{actual&&<Check size={14} aria-label="已记录" className="text-muted-foreground"/>}</TableCell></TableRow>})}
 </TableBody></Table>
 </section>})}
 </div>
 {record.notes&&<aside className="workout-note"><span className="text-xs text-muted-foreground">学员备注</span><p>{record.notes}</p></aside>}
 </section>
}
