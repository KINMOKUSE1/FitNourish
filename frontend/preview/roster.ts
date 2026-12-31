import { api } from "../src/api";
import { checked } from "../src/requests";
import type { components } from "../src/api.generated";

type Relation = components["schemas"]["RelationshipData"];
export const writeIntent = {
  params: { header: { "X-FitNourish-Request": "web" as const } },
};

async function student({ studentId, id }: Relation, signal: AbortSignal) {
  const profile = checked(
    await api.GET("/api/v1/students/{studentId}/profile", {
      signal,
      params: { path: { studentId }, query: { relationshipId: id } },
    }),
  );
  const { basic, goal, training, readiness } = profile;
  return {
    id,
    studentId,
    name: basic.displayName || "未填姓名",
    goal: goal.primaryGoal || "未填写主要目标",
    experience:
      training.experience &&
      {
        beginner: "初级",
        intermediate: "中级",
        advanced: "高级",
      }[training.experience],
    training: readiness.training,
    nutrition: readiness.nutrition,
  };
}
export type Student = Awaited<ReturnType<typeof student>>;

// Read all active relationships before doing any client-side filtering.
// There is no bulk profile endpoint. Bound concurrent requests on a wide list.
export async function roster(signal: AbortSignal) {
  const me = checked(await api.GET("/api/v1/me", { signal }));
  if (me.mustChangePassword || me.role !== "coach")
    return { me, students: undefined, coachName: undefined };
  return { me, ...(await loadRoster(me.id, signal)) };
}

export async function loadRoster(coachId: string, signal: AbortSignal) {
  let cursor: string | undefined;
  const active: Relation[] = [];
  do {
    const page: components["schemas"]["RelationshipPage"] = checked(
      await api.GET("/api/v1/relationships", {
        signal,
        params: { query: { cursor } },
      }),
    );
    active.push(
      ...page.items.filter((r) => !r.endedAt && r.coachId === coachId),
    );
    cursor = page.nextCursor ?? undefined;
  } while (cursor);

  const students: Student[] = [];
  for (let i = 0; i < active.length; i += 6) {
    students.push(
      ...(await Promise.all(
        active.slice(i, i + 6).map((r) => student(r, signal)),
      )),
    );
  }
  return { students, coachName: active[0]?.coachDisplayName || "教练" };
}
