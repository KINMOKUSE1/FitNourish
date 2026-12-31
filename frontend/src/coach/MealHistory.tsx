import {lazy,Suspense,useState} from "react";
import {Link} from "react-router";
import {CalendarDays,Utensils,ArrowUpRight} from "lucide-react";
import {Button} from "../../preview/ui/button";
import {Table,TableHeader,TableHead,TableBody,TableRow,TableCell} from "../../preview/ui/table";
import type {MealRecord} from "../meals/types";
import {formatted} from "../plans/nutrition-types";
import {ErrorNotice} from "../requests";
const Chart=lazy(()=>import("../progress/Chart"));
export function CoachMealHistory({records,error,pending,more,onMore,path}:{records:MealRecord[],error:unknown,pending:boolean,more:boolean,onMore:()=>void,path:(day:string,id:string)=>string}){
 const dates=Array.from(new Set(records.map(r=>r.eatenOn))).sort().reverse();
 const [chosen,choose]=useState("");
 const selected=dates.includes(chosen)?chosen:dates[0];
 const rows=records.filter(r=>r.eatenOn===selected);
 const totals=dates.map(day=>({day,actual:records.filter(r=>r.eatenOn===day).reduce((sum,r)=>sum+r.actual.energyKcal,0)})).reverse();
 const energy=rows.reduce((sum,r)=>sum+r.actual.energyKcal,0);
 return <section className="meal-history-workspace"><h1>饮食记录</h1><ErrorNotice error={error}/>{pending&&<p role="status">正在载入饮食…</p>}
 {records.length>0?<div className="diary-layout"><aside className="diary-dates"><h2><CalendarDays size={15} aria-hidden="true"/>日期</h2>{dates.map(day=>{const count=records.filter(r=>r.eatenOn===day).length;return <button type="button" key={day} aria-pressed={selected===day} onClick={()=>choose(day)}><span>{day}</span><small>{count} 餐</small></button>})}{more&&<Button variant="ghost" size="sm" onClick={onMore}>更早记录</Button>}</aside>
 <div className="diary-content"><div className="diary-summary"><span>{selected}</span><strong>{formatted(energy,true)}<small>kcal</small></strong><span>{rows.length} 餐已记录</span></div>
 <Table><TableHeader><TableRow><TableHead>餐次</TableHead><TableHead>食物</TableHead><TableHead className="text-right">能量 (kcal)</TableHead><TableHead className="text-right">蛋白质 (g)</TableHead><TableHead className="text-right">脂肪 (g)</TableHead><TableHead className="text-right">碳水 (g)</TableHead><TableHead><span className="sr-only">详情</span></TableHead></TableRow></TableHeader><TableBody>{rows.map(r=><TableRow key={r.id}><TableCell className="font-medium">{r.name}{r.status==="not_eaten"&&<span className="block text-xs text-muted-foreground">未进食</span>}</TableCell><TableCell className="diary-foods">{r.items.map(item=><span key={item.id}>{item.name}<small>{item.grams} g</small></span>)}</TableCell>{(["energyKcal","proteinG","fatG","carbohydrateG"] as const).map(k=><TableCell key={k} className="text-right tabular-nums">{formatted(r.actual[k],k==="energyKcal")}</TableCell>)}<TableCell><Link aria-label={"查看"+r.name} to={path(r.eatenOn,r.id)}><ArrowUpRight size={16} aria-hidden="true"/></Link></TableCell></TableRow>)}</TableBody></Table>
 <section className="diary-trend"><div className="flex items-center justify-between"><h2>每日已记录能量</h2><span className="text-xs text-muted-foreground">kcal</span></div><Suspense fallback={<p>载入图表…</p>}><Chart points={totals} label="每日饮食记录能量" unit="kcal" kind="bar"/></Suspense></section>
 </div></div>:!pending&&!error&&<div className="record-empty"><Utensils size={32} aria-hidden="true"/><h2>尚无饮食记录</h2></div>}
 </section>;
}
