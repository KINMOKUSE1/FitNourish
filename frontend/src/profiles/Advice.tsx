import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLoaderData } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, type Identity } from "../api";
import { Button } from "../ui";
import { titles, type Step } from "./fields";
import {
  checked,
  ErrorNotice,
  ApiFailure,
  isAccessFailure,
  useRefreshOnFocus,
} from "../requests";

export function ProfileAdvice({
  compact=false,
  studentId,
  relationshipId,
  onUnavailable,
}: {
  compact?:boolean;
  studentId?: string;
  relationshipId?: string;
  onUnavailable?: (reason: unknown) => void;
}) {
  const me = useLoaderData<Identity>();
  const [cursor, setCursor] = useState<string>();
  const query = useQuery({
    queryKey: [
      "profile-suggestions",
      me.id,
      studentId ?? "self",
      relationshipId ?? "history",
      cursor,
    ],
    queryFn: async () =>
      studentId
        ? checked(
            await api.GET("/api/v1/students/{studentId}/profile-suggestions", {
              params: {
                path: { studentId },
                query: { cursor, relationshipId },
              },
            }),
          )
        : checked(
            await api.GET("/api/v1/me/profile-suggestions", {
              params: { query: { cursor } },
            }),
          ),
  });
  useRefreshOnFocus(query.refetch);
  // 关系撤销后，由档案页统一清除私有内容并报告错误。
  const accessError =
    onUnavailable && isAccessFailure(query.error) ? query.error : null;
  useEffect(() => {
    if (accessError) onUnavailable?.(accessError);
  }, [accessError, onUnavailable]);
  if (accessError) return null;
  return (
    <section id="suggestions" aria-label="档案修改建议">
      {!compact&&<h2>档案修改建议</h2>}
      <ErrorNotice error={query.error} />
      {!query.error &&
        query.data?.items.map((item) => (
          <article className="message-row" key={item.id}>
            <p>
              {item.coachDisplayName} ·{" "}
              {new Date(item.createdAt).toLocaleString()}
              {item.relationshipEnded ? " · 历史指导关系" : ""}
            </p>
            <p className="advice-body">{item.body}</p>
            {me.role === "student" && item.step && (
              <Link to={`/student/profile?step=${item.step}`}>
                去补充{titles[item.step]}
              </Link>
            )}
          </article>
        ))}
      {query.data?.items.length === 0 && <p>暂无档案建议。</p>}
      {query.data?.nextCursor && (
        <Button
          type="button"
          onClick={() => setCursor(query.data!.nextCursor!)}
        >
          下一页建议
        </Button>
      )}
      {cursor && (
        <Button type="button" onClick={() => setCursor(undefined)}>
          返回建议第一页
        </Button>
      )}
      {studentId && relationshipId && (
        <SuggestionForm
          studentId={studentId}
          relationshipId={relationshipId}
          reload={query.refetch}
          onUnavailable={onUnavailable}
        />
      )}
    </section>
  );
}
function SuggestionForm({
  studentId,
  relationshipId,
  reload,
  onUnavailable,
}: {
  studentId: string;
  relationshipId: string;
  reload: () => Promise<unknown>;
  onUnavailable?: (reason: unknown) => void;
}) {
  const [error, setError] = useState<unknown>();
  const [sent, setSent] = useState(false);
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(
      z.object({
        body: z
          .string()
          .trim()
          .min(1, "请填写修改建议")
          .max(2000, "修改建议最多 2000 字"),
        step: z.string(),
      }),
    ),
    defaultValues: { body: "", step: "" },
  });
  return (
    <>
      <ErrorNotice error={error} />
      {sent && <p role="status">建议已发送，档案仍由学员本人修改。</p>}
      <form
        onSubmit={(event) => {
          void handleSubmit(async (values) => {
            setError(undefined);
            setSent(false);
            const fingerprint = JSON.stringify(values);
            if (attempt.current?.fingerprint !== fingerprint)
              attempt.current = { fingerprint, key: crypto.randomUUID() };
            try {
              checked(
                await api.POST(
                  "/api/v1/students/{studentId}/profile-suggestions",
                  {
                    params: {
                      path: { studentId },
                      header: {
                        "X-FitNourish-Request": "web",
                        "Idempotency-Key": attempt.current!.key,
                      },
                    },
                    body: {
                      body: values.body,
                      step: values.step ? (values.step as Step) : null,
                      expectedRelationshipId: relationshipId,
                    },
                  },
                ),
              );
              reset({ body: "", step: "" });
              attempt.current = null;
              setSent(true);
              await reload();
            } catch (reason) {
              if (
                reason instanceof ApiFailure &&
                ["RESOURCE_NOT_FOUND", "RELATIONSHIP_CHANGED"].includes(
                  reason.code,
                )
              )
                onUnavailable?.(reason);
              setError(reason);
            }
          })(event);
        }}
      >
        <fieldset className="step-fields" disabled={isSubmitting}>
          <div className="field">
            <label htmlFor="profile-suggestion">给学员的修改建议</label>
            <textarea
              id="profile-suggestion"
              maxLength={2000}
              {...register("body")}
            />
            {errors.body && <small role="alert">{errors.body.message}</small>}
          </div>
          <div className="field">
            <label htmlFor="suggestion-step">建议对应步骤</label>
            <select id="suggestion-step" {...register("step")}>
              <option value="">整体建议</option>
              {(Object.keys(titles) as Step[]).map((step) => (
                <option key={step} value={step}>
                  {titles[step]}
                </option>
              ))}
            </select>
          </div>
          <Button>发送修改建议</Button>
        </fieldset>
      </form>
    </>
  );
}
