import {MessageSquareText} from "lucide-react";
import {Sheet,SheetContent,SheetHeader,SheetTitle,SheetDescription} from "../../preview/ui/sheet";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLoaderData, useNavigate, useSearchParams } from "react-router";
import { api, type Identity } from "../api";
import type { components } from "../api.generated";
import {
  checked,
  ErrorNotice,
  isAccessFailure,
  useRefreshOnFocus,
} from "../requests";
import { Button } from "../ui";
import { Thread } from "./Thread";

type Context = components["schemas"]["ConversationCreate"];
export function OpenConversation({
  relationshipId,
}: {
  relationshipId: string;
}) {
  const me = useLoaderData<Identity>(),
    navigate = useNavigate();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>();
  return (
    <>
      <ErrorNotice error={error} />
      <Button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(undefined);
          try {
            const row = checked(
              await api.POST("/api/v1/conversations", {
                params: { header: { "X-FitNourish-Request": "web" } },
                body: { relationshipId },
              }),
            );
            navigate(`/${me.role}/conversations/${row.id}`);
          } catch (reason) {
            setError(reason);
          } finally {
            setBusy(false);
          }
        }}
      >
        打开私聊
      </Button>
    </>
  );
}
export function RecordDiscussion({
  kind,
  id,
}: {
  kind: "workout" | "meal";
  id: string;
}) {
  const me = useLoaderData<Identity>();
  const [params] = useSearchParams();
  const [open, setOpen] = useState(
    kind === "workout"
      ? params.get("feedback") === "1"
      : params.get("feedbackMeal") === id,
  );
  const context: Context =
    kind === "workout" ? { workoutLogId: id } : { mealLogId: id };
  const query = useQuery({
    queryKey: ["record-discussion", me.id, kind, id],
    enabled: open,
    retry: false,
    queryFn: async () =>
      checked(
        await api.POST("/api/v1/conversations", {
          params: { header: { "X-FitNourish-Request": "web" } },
          body: context,
        }),
      ),
  });
  useRefreshOnFocus(query.refetch, open);
  if(me.role==="coach")return <>
   <Button variant="ghost" aria-label="记录反馈" onClick={()=>setOpen(true)}><MessageSquareText size={15} aria-hidden="true"/>反馈</Button>
   <Sheet open={open} onOpenChange={setOpen}><SheetContent className="desk feedback-sheet w-full sm:max-w-xl">
    <SheetHeader><SheetTitle>{kind==="meal"?"饮食反馈":"训练反馈"}</SheetTitle><SheetDescription className="sr-only">围绕当前记录交流</SheetDescription></SheetHeader>
    <ErrorNotice error={query.error}/>
    {query.isPending&&open&&<p role="status" className="px-6 text-sm text-muted-foreground">正在载入反馈…</p>}
    {query.error&&<Button onClick={()=>void query.refetch()}>重试</Button>}
    {!isAccessFailure(query.error)&&query.data&&<Thread key={query.data.id} conversationId={query.data.id} embedded/>}
   </SheetContent></Sheet>
  </>;
  return (
    <section>
      <Button onClick={() => setOpen((value) => !value)}>
        {open ? "收起记录反馈" : "展开记录反馈"}
      </Button>
      {open && (
        <>
          <ErrorNotice error={query.error} />
          {query.error && (
            <Button onClick={() => void query.refetch()}>重试读取反馈</Button>
          )}
          {!isAccessFailure(query.error) && query.data && (
            <Thread key={query.data.id} conversationId={query.data.id} />
          )}
        </>
      )}
    </section>
  );
}
