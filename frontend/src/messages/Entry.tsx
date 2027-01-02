import { MessageSquareText } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "../../preview/ui/sheet";
import { useState } from "react";
import { CoachConversation } from "../coach/messages/CoachConversation";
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
import { conversationDestination } from "./links";

type Context = components["schemas"]["ConversationCreate"];
export function OpenConversation({
  relationshipId,
  label = "打开私聊",
}: {
  relationshipId: string;
  label?: string;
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
            navigate(conversationDestination(me.role, row));
          } catch (reason) {
            setError(reason);
          } finally {
            setBusy(false);
          }
        }}
      >
        {label}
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
  const requested =
    kind === "workout"
      ? params.get("feedback") === "1"
      : params.get("feedbackMeal") === id;
  const target = kind + ":" + id;
  const [openTarget, setOpenTarget] = useState<string | null>(
    requested ? target : null,
  );
  const open = openTarget === target;
  const setOpen = (value: boolean) => setOpenTarget(value ? target : null);
  const request = target + ":" + requested;
  const [previousRequest, setPreviousRequest] = useState(request);
  if (previousRequest !== request) {
    setPreviousRequest(request);
    setOpenTarget(requested ? target : null);
  }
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
  if (me.role === "coach")
    return (
      <>
        <Button
          variant="ghost"
          aria-label={kind === "meal" ? "饮食记录评论" : "训练记录评论"}
          onClick={() => setOpen(true)}
        >
          <MessageSquareText size={15} aria-hidden="true" />
          评论
        </Button>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent className="desk feedback-sheet h-dvh w-full gap-0 overflow-hidden sm:max-w-[600px]">
            <SheetHeader className="sr-only">
              <SheetTitle>
                {kind === "meal" ? "饮食记录评论" : "训练记录评论"}
              </SheetTitle>
              <SheetDescription>当前记录的讨论</SheetDescription>
            </SheetHeader>
            {query.error && (
              <div className="shrink-0 p-4">
                <ErrorNotice error={query.error} />
                {!isAccessFailure(query.error) && (
                  <Button onClick={() => void query.refetch()}>重试</Button>
                )}
              </div>
            )}
            {query.isPending && open && (
              <p role="status" className="p-4 text-sm text-muted-foreground">
                正在载入评论…
              </p>
            )}
            {!isAccessFailure(query.error) && query.data && (
              <div className="min-h-0 flex-1 overflow-hidden">
                <CoachConversation
                  key={query.data.id}
                  conversationId={query.data.id}
                  inDrawer
                  onRecordNavigate={() => setOpen(false)}
                />
              </div>
            )}
          </SheetContent>
        </Sheet>
      </>
    );
  return (
    <section>
      <Button onClick={() => setOpen(!open)}>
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
