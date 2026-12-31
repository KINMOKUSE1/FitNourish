import {useState} from "react";
import {useInfiniteQuery,useQueryClient} from "@tanstack/react-query";
import {Link,useLoaderData,useNavigate} from "react-router";
import {MessageSquareText,Plus,Search,LockKeyhole,Dumbbell,Utensils} from "lucide-react";
import {Button} from "../../preview/ui/button";
import {Input} from "../../preview/ui/input";
import {Badge} from "../../preview/ui/badge";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "../../preview/ui/dialog";
import {Command,CommandInput,CommandList,CommandEmpty,CommandItem} from "../../preview/ui/command";
import {api,type Identity} from "../api";
import {checked,ErrorNotice,isAccessFailure,useRefreshOnFocus} from "../requests";
import {inboxQuery,pollWhenVisible} from "../messages/queries";
import {Thread} from "../messages/Thread";
import {useRoster} from "./Students";

export function CoachMessages({conversationId}:{conversationId?:string}){
 const me=useLoaderData<Identity>(),navigate=useNavigate(),cache=useQueryClient();
 const query=useInfiniteQuery({...inboxQuery(me.id),refetchOnMount:false,refetchInterval:pollWhenVisible});
 useRefreshOnFocus(query.refetch);
 const [search,setSearch]=useState(""),[filter,setFilter]=useState("all"),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState<unknown>();
 const roster=useRoster(open);
 const all=isAccessFailure(query.error)?[]:query.data?.pages.flatMap(p=>p.items)||[];
 const rows=all.filter(r=>(filter==="all"||r.kind===filter)&&[r.studentName,r.recordLabel,r.lastMessage?.body].some(v=>v?.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())));
 const selected=conversationId||rows.find(r=>r.lastMessage)?.id||rows[0]?.id;
 const start=async(relationshipId:string)=>{
 setBusy(true);setError(undefined);
 try{
 const result=checked(await api.POST("/api/v1/conversations",{params:{header:{"X-FitNourish-Request":"web"}},body:{relationshipId}}));
 setOpen(false);await cache.invalidateQueries({queryKey:["inbox",me.id]});navigate("/coach/conversations/"+result.id);
 }catch(reason){setError(reason)}finally{setBusy(false)}
 };
 return <section className="coach-messages">
 <div className="message-page-heading"><h1>消息中心</h1><Button onClick={()=>setOpen(true)}><Plus aria-hidden="true"/>新建会话</Button></div>
 <ErrorNotice error={query.error}/>
 <div className="message-workspace">
 <aside className="conversation-list" aria-label="会话列表">
 <div className="conversation-tools"><div className="relative"><Search aria-hidden="true" size={16} className="absolute left-3 top-2.5 text-muted-foreground"/><Input className="pl-9" aria-label="搜索会话" placeholder="搜索学员或消息…" value={search} onChange={e=>setSearch(e.target.value)}/></div>
 <div className="flex gap-1">{[["all","全部"],["private","私聊"],["feedback","记录反馈"]].map(([value,label])=><Button key={value} size="sm" variant="ghost" aria-pressed={filter===value} className="flex-1 text-xs aria-pressed:bg-muted aria-pressed:font-semibold" onClick={()=>setFilter(value)}>{label}</Button>)}</div></div>
 <div className="conversation-rows">
 {query.isPending&&<p role="status" className="p-5 text-sm text-muted-foreground">正在载入会话…</p>}
 {!query.isPending&&!rows.length&&<div className="conversation-empty"><MessageSquareText aria-hidden="true" size={24}/><p>{search?"没有匹配的会话":filter==="all"?"尚无会话":"暂无此类会话"}</p>{!search&&<Button variant="outline" size="sm" onClick={()=>setOpen(true)}>联系学员</Button>}</div>}
 {rows.map(r=><Link key={r.id} aria-current={selected===r.id?"page":undefined} to={"/coach/conversations/"+r.id} className="conversation-row">
 <span className="conversation-avatar">{(r.studentName||"学员").slice(0,1)}</span>
 <span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2"><strong className="truncate font-medium">{r.studentName||"学员"}</strong><time className="shrink-0 text-[11px] text-muted-foreground">{r.lastMessage?new Date(r.lastMessage.createdAt).toLocaleDateString("zh-CN",{month:"2-digit",day:"2-digit"}):""}</time></span>
 <span className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">{r.kind==="feedback"?r.workoutLogId?<Dumbbell aria-hidden="true" size={12}/>:<Utensils aria-hidden="true" size={12}/>:<MessageSquareText aria-hidden="true" size={12}/>}<span className="truncate">{r.kind==="feedback"?r.recordLabel:"私聊"}</span>{!r.writable&&<LockKeyhole size={12} aria-label="只读"/>}</span>
 <span className="mt-1 block truncate text-xs text-muted-foreground">{r.lastMessage?.body||"尚无消息"}</span></span>
 {r.unreadCount>0&&<Badge className="shrink-0 px-1.5 text-xs">{r.unreadCount}</Badge>}
 </Link>)}
 {query.hasNextPage&&<Button className="m-4" variant="ghost" size="sm" disabled={query.isFetchingNextPage} onClick={()=>void query.fetchNextPage()}>载入更多会话</Button>}
 </div>
 </aside>
 <div className="conversation-current">
 {selected?<Thread key={selected} conversationId={selected} embedded/>:<div className="conversation-welcome"><span className="welcome-symbol"><MessageSquareText aria-hidden="true" size={32}/></span><h2>与学员保持联系</h2><p>选择会话继续交流，或发起新的对话。</p><Button variant="outline" onClick={()=>setOpen(true)}><Plus aria-hidden="true"/>联系学员</Button></div>}
 </div></div>
 <Dialog open={open} onOpenChange={setOpen}><DialogContent className="desk sm:max-w-md"><DialogHeader><DialogTitle>联系学员</DialogTitle><DialogDescription>选择一位正在指导的学员</DialogDescription></DialogHeader>
 <ErrorNotice error={error||roster.error}/>
 <Command><CommandInput placeholder="搜索学员姓名…"/><CommandList>{roster.isFetching?<p role="status" className="p-4 text-sm">正在载入学员…</p>:<><CommandEmpty>没有匹配的学员</CommandEmpty>{roster.data?.students.map(s=><CommandItem disabled={busy} key={s.id} value={s.id} keywords={[s.name]} onSelect={()=>void start(s.id)}><span className="conversation-avatar">{s.name.slice(0,1)}</span><span>{s.name}</span></CommandItem>)}</>}</CommandList></Command>
 </DialogContent></Dialog>
 </section>
}
