import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLoaderData, useParams } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, type Identity } from "../api";
import type { components } from "../api.generated";
import { Textarea } from "../../preview/ui/textarea";
import { Button } from "../ui";
import { checked, ErrorNotice, useRefreshOnFocus } from "../requests";

export function PrivateNotePage() {
  const me = useLoaderData<Identity>();
  const { relationshipId = "" } = useParams();
  return (
    <section className="card home">
      <h1>我的私人备注</h1>
      <p>
        <Link to="/coach/relationships">返回学员名单</Link>
      </p>
      <PrivateNoteEditor
        key={`${me.id}:${relationshipId}`}
        relationshipId={relationshipId}
      />
    </section>
  );
}
export function PrivateNoteEditor({
  compact = false,
  onDirtyChange,
  relationshipId,
}: {
  relationshipId: string;
  compact?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const me = useLoaderData<Identity>();
  const query = useQuery({
    queryKey: ["private-note", me.id, relationshipId],
    queryFn: async () =>
      checked(
        await api.GET("/api/v1/relationships/{relationshipId}/private-note", {
          params: { path: { relationshipId } },
        }),
      ),
  });
  useRefreshOnFocus(query.refetch);
  return (
    <section id="private-note" aria-label="教练私人备注">
      {!compact && <h2>教练私人备注</h2>}
      <ErrorNotice error={query.error} />
      {!query.error && query.data && (
        <PrivateNoteForm
          compact={compact}
          onDirtyChange={onDirtyChange}
          note={query.data}
          relationshipId={relationshipId}
          reload={query.refetch}
        />
      )}
    </section>
  );
}
function PrivateNoteForm({
  compact = false,
  onDirtyChange,
  note,
  relationshipId,
  reload,
}: {
  compact?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
  note: components["schemas"]["NoteView"];
  relationshipId: string;
  reload: () => Promise<{ data?: components["schemas"]["NoteView"] }>;
}) {
  const me = useLoaderData<Identity>();
  const cache = useQueryClient();
  const [revision, setRevision] = useState(note.revision);
  const [error, setError] = useState<unknown>();
  const [saved, setSaved] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(z.object({ body: z.string().max(8000) })),
    defaultValues: { body: note.body },
  });
  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);
  return (
    <>
      <ErrorNotice error={error} />
      {saved && <p role="status">私人备注已保存，仅你可见。</p>}
      {note.revision !== revision && (
        <p role="alert">私人备注已有新版本，当前输入仍保留。</p>
      )}
      <form
        onSubmit={handleSubmit(async (values) => {
          setError(undefined);
          setSaved(false);
          try {
            const updated = checked(
              await api.PUT(
                "/api/v1/relationships/{relationshipId}/private-note",
                {
                  params: {
                    path: { relationshipId },
                    header: { "X-FitNourish-Request": "web" },
                  },
                  body: { revision, body: values.body },
                },
              ),
            );
            cache.setQueryData(
              ["private-note", me.id, relationshipId],
              updated,
            );
            setRevision(updated.revision);
            reset({ body: updated.body });
            setSaved(true);
          } catch (reason) {
            setError(reason);
          }
        })}
      >
        <div className="field">
          <label htmlFor="coach-private-note">我的私人备注</label>
          <Textarea
            className={compact ? "min-h-72 resize-y bg-white" : undefined}
            id="coach-private-note"
            maxLength={8000}
            disabled={isSubmitting}
            {...register("body")}
          />
        </div>
        <Button disabled={isSubmitting}>保存私人备注</Button>
      </form>
      {(!compact || !!error || note.revision !== revision) && (
        <Button
          type="button"
          onClick={async () => {
            if (
              isDirty &&
              !window.confirm("重新载入会替换当前未保存备注，确定继续？")
            )
              return;
            const result = await reload();
            if (result.data) {
              setRevision(result.data.revision);
              reset({ body: result.data.body });
              setError(undefined);
              setSaved(false);
            }
          }}
        >
          重新载入私人备注
        </Button>
      )}
    </>
  );
}
