import { useId, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link, useLoaderData } from "react-router";
import { ChevronRight, Dumbbell, Files, Utensils } from "lucide-react";
import { Card } from "../../../preview/ui/card";
import { Button } from "../../../preview/ui/button";
import { ScrollArea } from "../../../preview/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../preview/ui/select";
import { api, type Identity } from "../../api";
import {
  checked,
  ErrorNotice,
  isAccessFailure,
  useRefreshOnFocus,
} from "../../requests";
import { businessToday, type Draft, type Version } from "../../plans/types";

type Props = {
  drafts: Draft[];
  studentId: string;
  relationshipId: string;
  moreDrafts: boolean;
  fetchingDrafts: boolean;
  onMoreDrafts: () => void;
};

function versionState(version: Version) {
  if (!version.effectiveFrom || !version.effectiveTo) return "已撤回";
  if (version.effectiveTo < businessToday()) return "历史";
  return version.effectiveFrom > businessToday() ? "待生效" : "生效中";
}
function ResourceRow({
  name,
  kind,
  to,
  meta,
}: {
  name: string;
  kind: Draft["kind"];
  to: string;
  meta: string;
}) {
  const Icon = kind === "training" ? Dumbbell : Utensils;
  return (
    <Link className="plan-resource-row" to={to} title={name}>
      <Icon
        size={16}
        aria-label={kind === "training" ? "训练计划" : "营养计划"}
      />
      <div className="plan-resource-text">
        <strong>{name}</strong>
        <small>{meta}</small>
      </div>
      <ChevronRight size={14} aria-hidden="true" />
    </Link>
  );
}

export function PlanResources({
  drafts,
  studentId,
  relationshipId,
  moreDrafts,
  fetchingDrafts,
  onMoreDrafts,
}: Props) {
  const me = useLoaderData<Identity>();
  const labelId = useId();
  const [view, setView] = useState<"drafts" | "versions">("drafts");
  const versions = useInfiniteQuery({
    queryKey: ["plan-versions", me.id, studentId, relationshipId],
    initialPageParam: null as string | null,
    enabled: view === "versions",
    queryFn: async ({ pageParam, signal }) =>
      checked(
        await api.GET("/api/v1/students/{studentId}/plan-versions", {
          signal,
          params: {
            path: { studentId },
            query: { relationshipId, cursor: pageParam ?? undefined },
          },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  useRefreshOnFocus(versions.refetch, view === "versions");
  const visibleDrafts = drafts.filter((draft) => !draft.publishedVersionId);
  const visibleVersions = isAccessFailure(versions.error)
    ? []
    : (versions.data?.pages.flatMap((page) => page.items) ?? []);
  return (
    <Card className="plan-resources gap-0 py-0 shadow-none">
      <header className="plan-resources-heading">
        <h2 id={labelId}>计划资源</h2>
        <Select
          value={view}
          onValueChange={(value) => setView(value as "drafts" | "versions")}
        >
          <SelectTrigger size="sm" aria-label="选择计划资源类型">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="drafts">草稿</SelectItem>
            <SelectItem value="versions">已交付版本</SelectItem>
          </SelectContent>
        </Select>
      </header>
      {view === "versions" && versions.error && (
        <div className="plan-resources-error">
          <ErrorNotice error={versions.error} />
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void versions.refetch()}
          >
            重试
          </Button>
        </div>
      )}
      <ScrollArea className="plan-resources-scroll" aria-labelledby={labelId}>
        {view === "drafts" ? (
          <>
            {visibleDrafts.map((draft) => (
              <ResourceRow
                key={draft.id}
                name={draft.name}
                kind={draft.kind}
                to={`/coach/drafts/${draft.id}`}
                meta={[
                  `修订 ${draft.revision}`,
                  draft.startsOn && draft.endsOn
                    ? `${draft.startsOn} — ${draft.endsOn}`
                    : draft.startsOn,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              />
            ))}
            {!visibleDrafts.length && (
              <div className="plan-resources-empty">
                <Files size={18} aria-hidden="true" />
                <span>{moreDrafts ? "已加载内容暂无草稿" : "尚无草稿"}</span>
              </div>
            )}
          </>
        ) : (
          <>
            {versions.isPending && (
              <p role="status" className="plan-resources-empty">
                正在读取版本…
              </p>
            )}
            {visibleVersions.map((version) => (
              <ResourceRow
                key={version.id}
                name={version.name}
                kind={version.kind}
                to={`/coach/plan-versions/${version.id}`}
                meta={`${versionState(version)} · ${version.start} — ${version.end}`}
              />
            ))}
            {!versions.isPending &&
              !versions.error &&
              !visibleVersions.length && (
                <div className="plan-resources-empty">
                  <Files size={18} aria-hidden="true" />
                  <span>暂无已交付版本</span>
                </div>
              )}
          </>
        )}
      </ScrollArea>
      {view === "drafts" && moreDrafts && (
        <footer className="plan-resources-footer">
          <Button
            variant="ghost"
            size="sm"
            disabled={fetchingDrafts}
            onClick={onMoreDrafts}
          >
            {fetchingDrafts ? "正在载入…" : "更多草稿"}
          </Button>
        </footer>
      )}
      {view === "versions" && versions.hasNextPage && (
        <footer className="plan-resources-footer">
          <Button
            variant="ghost"
            size="sm"
            disabled={versions.isFetchingNextPage}
            onClick={() => void versions.fetchNextPage()}
          >
            {versions.isFetchingNextPage ? "正在载入…" : "更多版本"}
          </Button>
        </footer>
      )}
    </Card>
  );
}
