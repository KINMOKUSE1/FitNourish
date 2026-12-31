import {lazy,Suspense} from "react";
import {Target,Scale,ArrowUpRight} from "lucide-react";
import {Link} from "react-router";
import {Button} from "../../preview/ui/button";
import {Progress} from "../../preview/ui/progress";
import {Badge} from "../../preview/ui/badge";
import {Select,SelectTrigger,SelectValue,SelectContent,SelectItem} from "../../preview/ui/select";
import {Table,TableHeader,TableHead,TableBody,TableRow,TableCell} from "../../preview/ui/table";
import {metrics,type Measurement,type Metric,type Goal} from "../metrics/fields";
import type {components} from "../api.generated";
import {ErrorNotice} from "../requests";
const Trend=lazy(()=>import("../metrics/Trend"));
type GoalPage=components["schemas"]["GoalPage"];
export function CoachBody({items,page,history,metric,onMetric,error,pending,more,onMore,moreGoals,onMoreGoals,studentId,relationshipId}:{items:Measurement[],page?:GoalPage,history:Goal[],metric:Metric,onMetric:(m:Metric)=>void,error:unknown,pending:boolean,more:boolean,onMore:()=>void,moreGoals:boolean,onMoreGoals:()=>void,studentId:string,relationshipId?:string}){
 const ordered=[...items].sort((a,b)=>Date.parse(b.measuredAt)-Date.parse(a.measuredAt));
 const unit=metric==="weight_kg"?"kg":metric==="body_fat_percent"?"%":"cm";
 const latest=ordered[0],first=ordered.at(-1);
 const change=latest&&first&&ordered.length>1?Math.round((latest.value-first.value)*100)/100:null;
 const summary=page?.summary;
 const weight=(v:number|null|undefined)=>v==null?"—":v+" kg";
 return <section className="coach-body">
 <div className="body-heading"><h1>体测与目标</h1><Select value={metric} onValueChange={value=>onMetric(value as Metric)}><SelectTrigger className="w-44 bg-white" aria-label="查看指标"><SelectValue/></SelectTrigger><SelectContent>{Object.entries(metrics).map(([k,label])=><SelectItem value={k} key={k}>{label}</SelectItem>)}</SelectContent></Select></div>
 <ErrorNotice error={error}/>{pending&&<p role="status">正在载入测量…</p>}
 {!error&&<div className="body-composition">
 <div className="body-primary">
 <section className="body-chart-panel"><div className="body-chart-top"><div><p>{metrics[metric]}</p><strong>{latest?.value??"—"}{latest&&<small>{unit}</small>}</strong></div>{change!=null&&<div className="body-change"><span>区间变化</span><b>{change>0?"+":""}{change} {unit}</b></div>}</div>
 {items.length>0?<Suspense fallback={<p role="status">载入曲线…</p>}><Trend items={items} label={metrics[metric]}/></Suspense>:<div className="body-chart-empty"><Scale size={32} aria-hidden="true"/><span>尚无测量记录</span></div>}
 </section>
 <section className="body-history"><h2>测量历史</h2><Table><TableHeader><TableRow><TableHead>测量日期</TableHead><TableHead>时间</TableHead><TableHead className="text-right">{metrics[metric]}</TableHead></TableRow></TableHeader><TableBody>{ordered.map(item=><TableRow key={item.id}><TableCell>{new Date(item.measuredAt).toLocaleDateString("zh-CN")}</TableCell><TableCell className="text-muted-foreground">{new Date(item.measuredAt).toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit"})}</TableCell><TableCell className="text-right tabular-nums font-medium">{item.value}</TableCell></TableRow>)}{!ordered.length&&<TableRow><TableCell colSpan={3} className="h-20 text-center text-muted-foreground">暂无记录</TableCell></TableRow>}</TableBody></Table>{more&&<Button variant="ghost" onClick={onMore}>更早记录</Button>}</section>
 </div>
 <aside className="body-secondary">
 <section className="body-goal-panel"><h2><Target size={17} aria-hidden="true"/>当前阶段</h2>
 {page?.current?<><h3>{page.current.primaryGoal}</h3><p className="body-goal-date">{page.current.startsOn}{page.current.deadline?" — "+page.current.deadline:" 起"}</p>
 {summary?.progressPercent!=null&&<div className="body-goal-progress"><strong>{summary.progressPercent}%</strong><Progress value={summary.progressPercent} aria-label="目标进度" className="mt-3 h-1.5"/></div>}
 <dl>{[["起始体重",weight(summary?.baselineKg)],["目标体重",weight(summary?.targetKg)],["最新体重",weight(summary?.latestKg)],["实际变化",weight(summary?.actualChangeKg)]].filter(([,v])=>v!=="—").map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
 {summary?.daysRemaining!=null&&<span className="body-days">{summary.daysRemaining>=0?"距截止 "+summary.daysRemaining+" 天":"已过截止 "+(-summary.daysRemaining)+" 天"}</span>}
 </>:<div className="body-no-stage"><Target size={28} aria-hidden="true"/><span>尚未开始目标阶段</span><Link to={"/coach/students/"+studentId+"/profile"+(relationshipId?"?relationshipId="+relationshipId:"")}>查看学员目标<ArrowUpRight size={14} aria-hidden="true"/></Link></div>}
 </section>
 {history.length>0&&<section className="body-goal-history"><h2>阶段记录</h2>{history.map(goal=><article key={goal.id}><div className="flex items-center justify-between gap-3"><strong>{goal.primaryGoal}</strong><Badge variant="outline">{goal.endedAt?"已结束":"当前"}</Badge></div><time>{goal.startsOn}</time>{goal.targetWeightKg!=null&&<span>目标 {goal.targetWeightKg} kg</span>}</article>)}{moreGoals&&<Button variant="ghost" size="sm" onClick={onMoreGoals}>更多阶段</Button>}</section>}
 </aside></div>}
 </section>;
}
