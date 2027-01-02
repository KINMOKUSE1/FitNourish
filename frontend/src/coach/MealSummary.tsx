import {Utensils,Minus} from "lucide-react";
import {Table,TableHeader,TableHead,TableRow,TableBody,TableCell} from "../../preview/ui/table";
import {Badge} from "../../preview/ui/badge";
import type {MealRecord,MealSlot} from "../meals/types";
import {formatted} from "../plans/nutrition-types";
import {RecordDiscussion} from "../messages/Entry";
export function MealSummary({record,slot}:{record?:MealRecord|null,slot?:MealSlot["slot"]}){
 const actual=record?.actual;
 return <section className="meal-summary" id={record?"meal-"+record.id:undefined}>
 <header><div className="flex items-center gap-3"><Utensils size={17} aria-hidden="true"/><h2>{slot?.name||record?.name}</h2><Badge variant="outline">{record?.status==="not_eaten"?"未进食":record?"已记录":"待记录"}</Badge></div>{record?.canDiscuss&&<RecordDiscussion kind="meal" id={record.id}/>}</header>
 <div className="meal-numbers">
 <div><span>实际摄入</span><strong>{actual?formatted(actual.energyKcal,true):"—"}{actual&&<small>kcal</small>}</strong></div>
 {slot&&<div><span>计划能量</span><strong>{formatted(slot.planned.energyKcal,true)}<small>kcal</small></strong></div>}
 {actual&&<div className="meal-macros"><span>蛋白质 <b>{formatted(actual.proteinG)} g</b></span><span>脂肪 <b>{formatted(actual.fatG)} g</b></span><span>碳水 <b>{formatted(actual.carbohydrateG)} g</b></span></div>}
 </div>
 {record?.status==="recorded"?<Table><TableHeader><TableRow><TableHead>实际食物</TableHead><TableHead className="text-right">份量 (g)</TableHead><TableHead className="text-right">能量 (kcal)</TableHead><TableHead className="text-right">蛋白质 (g)</TableHead><TableHead className="text-right">脂肪 (g)</TableHead><TableHead className="text-right">碳水 (g)</TableHead></TableRow></TableHeader><TableBody>
 {record.items.map(item=><TableRow key={item.id}><TableCell className="font-medium">{item.name}</TableCell><TableCell className="text-right">{formatted(item.grams)}</TableCell><TableCell className="text-right">{formatted(item.actual.energyKcal,true)}</TableCell><TableCell className="text-right">{formatted(item.actual.proteinG)}</TableCell><TableCell className="text-right">{formatted(item.actual.fatG)}</TableCell><TableCell className="text-right">{formatted(item.actual.carbohydrateG)}</TableCell></TableRow>)}
 </TableBody></Table>:<div className="meal-no-items"><Minus size={16} aria-hidden="true"/>{record?"本餐未进食":"本餐尚未记录"}</div>}
 </section>;
}
