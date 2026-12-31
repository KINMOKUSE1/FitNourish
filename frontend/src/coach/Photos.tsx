import {useState} from "react";
import {useNavigate} from "react-router";
import {Camera,ImageIcon,Expand} from "lucide-react";
import {Input,Button} from "../ui";
import {Select,SelectTrigger,SelectValue,SelectContent,SelectItem} from "../../preview/ui/select";
import {Dialog,DialogContent,DialogHeader,DialogTitle} from "../../preview/ui/dialog";
import {PrivateImage} from "../photos/PrivateImage";
import type {components} from "../api.generated";
import {ErrorNotice} from "../requests";
type Photo=components["schemas"]["PhotoView"];
export function CoachPhotos({photos,loading,error,more,onMore}:{photos:Photo[],loading:boolean,error:unknown,more:boolean,onMore:()=>void}){
 const navigate=useNavigate();
 const [angle,setAngle]=useState("front"),[earlier,setEarlier]=useState(""),[later,setLater]=useState(""),[original,setOriginal]=useState<Photo>();
 const dates=Array.from(new Set(photos.map(p=>p.takenOn))).sort();
 const first=earlier||dates[0]||"",last=later||dates.at(-1)||"";
 const label=angle==="front"?"正面":angle==="side"?"侧面":"背面";
 return <section className="coach-photos">
 <div className="history-heading"><h1>进度照片</h1><Select value={angle} onValueChange={setAngle}><SelectTrigger className="w-40 bg-white" aria-label="比较角度"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="front">正面</SelectItem><SelectItem value="side">侧面</SelectItem><SelectItem value="back">背面</SelectItem></SelectContent></Select></div>
 <ErrorNotice error={error}/>
 {loading&&<p role="status" className="text-xs text-muted-foreground">正在载入照片…</p>}
 {!photos.length&&!loading&&!error?<div className="photos-empty"><Camera size={40} aria-hidden="true"/><h2>尚无已分享的照片</h2><Button variant="outline" onClick={()=>navigate("/coach/messages")}>联系学员</Button></div>:!error&&<>
 <div className="photo-compare-grid">{[{day:first,label:"较早日期",change:setEarlier},{day:last,label:"较晚日期",change:setLater}].map(item=>{
 const photo=photos.find(p=>p.takenOn===item.day&&p.angle===angle);
 return <section key={item.label}><Input id={item.label} label={item.label} type="date" value={item.day} onChange={e=>item.change(e.target.value)}/>
 <button type="button" className="photo-stage" disabled={!photo||loading} onClick={()=>setOriginal(photo)}>
 {photo&&!loading?<PrivateImage id={photo.id} variant="thumbnail" alt={item.day+" "+label}/>:<span className="photo-placeholder"><ImageIcon size={28} aria-hidden="true"/><span>{loading?"载入中":"暂无"+label+"照片"}</span></span>}
 {photo&&<span className="photo-expand"><Expand size={15} aria-hidden="true"/>查看原图</span>}
 </button></section>
 })}</div>
 <div className="mt-8 mb-4 flex items-center justify-between"><h2>拍摄记录</h2><span className="text-xs text-muted-foreground">{dates.length} 次记录</span></div>
 <div className="photo-filmstrip">{photos.filter(p=>p.angle===angle).map(p=><button type="button" key={p.id} onClick={()=>{setLater(p.takenOn)}} aria-label={"比较 "+p.takenOn} className={last===p.takenOn?"selected":""}>{!loading&&<PrivateImage id={p.id} variant="thumbnail" alt={p.takenOn+" "+label}/>}<time>{p.takenOn}</time></button>)}</div>
 {more&&<Button variant="outline" onClick={onMore}>更多照片</Button>}
 </>}
 <Dialog open={!!original} onOpenChange={open=>{if(!open)setOriginal(undefined)}}><DialogContent className="desk photo-original sm:max-w-xl"><DialogHeader><DialogTitle>{original?.takenOn} · {label}</DialogTitle></DialogHeader>{original&&!loading&&!error&&<PrivateImage id={original.id} variant="original" alt={original.takenOn+"原图"}/>}</DialogContent></Dialog>
 </section>
}
