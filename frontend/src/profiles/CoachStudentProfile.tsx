import { StudentProfile } from "../coach/StudentProfile";
import { profileQuery } from "../private-queries";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLoaderData, useParams, useSearchParams } from "react-router";
import { type Identity } from "../api";
import { ErrorNotice, useRefreshOnFocus } from "../requests";

export function CoachStudentProfilePage() {
  const me = useLoaderData<Identity>();
  const { studentId = "" } = useParams();
  const [params] = useSearchParams();
  return (
    <CoachStudentContent
      key={`${me.id}:${studentId}:${params.get("relationshipId")}`}
      studentId={studentId}
    />
  );
}
function CoachStudentContent({ studentId }: { studentId: string }) {
  const me = useLoaderData<Identity>();
  const cache = useQueryClient();
  const [params] = useSearchParams();
  const relationshipId = params.get("relationshipId") ?? undefined;
  const [accessError, setAccessError] = useState<unknown>();
  const query = useQuery({
    ...profileQuery(me.id, studentId, relationshipId),
    enabled: !accessError,
    gcTime: 0,
    refetchOnMount: false,
  });
  useRefreshOnFocus(query.refetch, !accessError);
  const unavailable = (reason: unknown) => {
    setAccessError(reason);
    // 重新聚焦时路由也会核对权限，不能取消正在等待的 loader。
    cache.removeQueries({
      queryKey: ["student-profile", me.id, studentId],
      fetchStatus: "idle",
    });
    cache.removeQueries({
      queryKey: ["profile-suggestions", me.id, studentId],
    });
  };
  if (!accessError && !query.error && query.data)
    return (
      <StudentProfile
        key={`${studentId}:${query.data.relationshipId}`}
        profile={query.data}
        studentId={studentId}
        onUnavailable={unavailable}
      />
    );
  return (
    <section>
      <ErrorNotice error={accessError ?? query.error} />
      {query.isPending && !accessError && <p role="status">正在载入档案…</p>}
    </section>
  );
}
