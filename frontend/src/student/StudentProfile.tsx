import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Link,
  useLoaderData,
  useNavigate,
  useSearchParams,
} from "react-router";
import {
  ArrowLeft,
  Camera,
  Check,
  ChevronRight,
  ClipboardList,
  Dumbbell,
  HeartPulse,
  MessageSquareText,
  Scale,
  Target,
  UserRound,
  Utensils,
} from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Progress } from "../../preview/ui/progress";
import { Skeleton } from "../../preview/ui/skeleton";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "../../preview/ui/sheet";
import type { Identity } from "../api";
import { ErrorNotice, isAccessFailure } from "../requests";
import { useMyProfile } from "../profiles/useMyProfile";
import { fields, titles, type Profile, type Step } from "../profiles/fields";
import { ProfileAdvice } from "../profiles/Advice";
import { Avatar as ExistingAvatar } from "../avatars/Avatar";
import { StudentAvatar } from "./StudentAvatar";
import {
  StudentProfileEditor,
  type EditableProfileStep,
} from "./StudentProfileEditor";
import { metricNumber as n } from "./body-display";
const sections = [
  { step: "basic", title: "基础资料", Icon: UserRound },
  { step: "training", title: "我的训练", Icon: Dumbbell },
  { step: "diet", title: "饮食习惯", Icon: Utensils },
  { step: "health", title: "健康与运动限制", Icon: HeartPulse },
] as const;
export function StudentProfile() {
  const me = useLoaderData<Identity>(),
    query = useMyProfile(me),
    cache = useQueryClient(),
    navigate = useNavigate(),
    [params, setParams] = useSearchParams();
  const profile = !isAccessFailure(query.error) ? query.data : undefined;
  const [editor, setEditor] = useState<{
      profile: Profile;
      step: EditableProfileStep;
    }>(),
    [avatar, setAvatar] = useState(false),
    [advice, setAdvice] = useState(false),
    [readiness, setReadiness] = useState<"training" | "nutrition">(),
    [notice, setNotice] = useState("");
  const requested = params.get("step");
  const [handled, setHandled] = useState<string | null>(null);
  const adviceRequested = params.get("advice") === "1";
  const [previousAdvice, setPreviousAdvice] = useState(false);
  if (previousAdvice !== adviceRequested) {
    setPreviousAdvice(adviceRequested);
    if (adviceRequested) setAdvice(true);
  }
  if (!requested && handled !== null) setHandled(null);
  if (profile && requested && handled !== requested) {
    setHandled(requested);
    // Invalid links open the first editable section instead of a dead end.
    const step = Object.hasOwn(titles, requested) ? requested : "basic";
    if (step !== "goal")
      setEditor({ profile, step: step as EditableProfileStep });
  }
  useEffect(() => {
    if (requested === "goal")
      navigate("/student/body?tab=goals", { replace: true });
  }, [requested, navigate]);
  const close = () => {
    setEditor(undefined);
    const next = new URLSearchParams(params);
    next.delete("step");
    setParams(next, { replace: true });
  };
  const open = (step: Step) => {
    setReadiness(undefined);
    if (step === "goal") {
      navigate("/student/body?tab=goals");
      return;
    }
    setParams({ step });
  };
  const summary = (step: EditableProfileStep) => {
    if (!profile) return "";
    const group = profile[step] as Record<string, unknown>;
    return (
      fields[step]
        .filter((f) => !f.when || group[f.when.field] === f.when.value)
        .map((f) => {
          const value = group[f.name];
          if (value == null || value === "" || Array.isArray(value))
            return null;
          return (
            f.options?.find(([id]) => id === value)?.[1] ??
            (typeof value === "string"
              ? value
              : f.name === "heightCm"
                ? `${value}cm`
                : String(value))
          );
        })
        .filter(Boolean)
        .slice(0, 3)
        .join(" · ") || "点击补充"
    );
  };
  return (
    <div className="student-profile-page">
      <div className="student-subpage-heading">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/student" aria-label="返回今日">
            <ArrowLeft size={21} />
          </Link>
        </Button>
        <h1>个人资料</h1>
      </div>
      {notice && (
        <p className="student-saved-notice" role="status">
          {notice}
        </p>
      )}
      <ErrorNotice error={query.error} />
      {query.error && (
        <Button variant="outline" onClick={() => void query.refetch()}>
          重新加载资料
        </Button>
      )}
      {query.isPending && <Skeleton className="h-52 w-full rounded-2xl" />}
      {profile && (
        <>
          <section className="student-person-hero">
            <div className="student-person-portrait">
              <StudentAvatar
                accountId={me.id}
                name={profile.basic.displayName ?? "我"}
                size={76}
              />
              <Button
                variant="secondary"
                size="icon-sm"
                aria-label="更换头像"
                onClick={() => setAvatar(true)}
              >
                <Camera size={15} />
              </Button>
            </div>
            <div>
              <h2>{profile.basic.displayName || "我的资料"}</h2>
              <p>
                {profile.basic.heightCm != null
                  ? `${n(profile.basic.heightCm)} cm`
                  : "补充基本信息"}
                {profile.basic.weightKg != null
                  ? ` · ${n(profile.basic.weightKg)} kg`
                  : ""}
              </p>
              <button type="button" onClick={() => open("basic")}>
                编辑基础资料
                <ChevronRight size={13} />
              </button>
            </div>
          </section>
          <section className="student-profile-completion">
            <div>
              <span>资料完成度</span>
              <strong>{n(profile.completion.percent)}%</strong>
            </div>
            <Progress
              value={profile.completion.percent}
              className="h-1.5"
              aria-label="个人资料完成度"
            />
            <p>
              已填写 {profile.completion.completed}/
              {profile.completion.required} 项
            </p>
          </section>
          <div className="student-profile-readiness">
            {(["training", "nutrition"] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => setReadiness(kind)}
              >
                {kind === "training" ? (
                  <Dumbbell size={19} />
                ) : (
                  <Utensils size={19} />
                )}
                <div>
                  <strong>{kind === "training" ? "训练" : "营养"}资料</strong>
                  <span>
                    {profile.readiness[kind].ready
                      ? "已齐全"
                      : `还需补充 ${profile.readiness[kind].missingFields.length} 项`}
                  </span>
                </div>
                {profile.readiness[kind].ready ? (
                  <Check size={17} />
                ) : (
                  <ChevronRight size={17} />
                )}
              </button>
            ))}
          </div>
          <section className="student-profile-sections">
            {sections.map(({ step, title, Icon }) => (
              <button key={step} type="button" onClick={() => open(step)}>
                <span>
                  <Icon size={20} />
                </span>
                <div>
                  <h2>{title}</h2>
                  <p>{summary(step)}</p>
                </div>
                <span className="student-profile-count">
                  {profile.completion.byStep[step].completed}/
                  {profile.completion.byStep[step].required}
                </span>
                <ChevronRight size={17} />
              </button>
            ))}
            <Link to="/student/body?tab=goals">
              <span>
                <Target size={20} />
              </span>
              <div>
                <h2>阶段目标</h2>
                <p>{profile.goal.primaryGoal || "给下一阶段定一个方向"}</p>
              </div>
              <ChevronRight size={17} />
            </Link>
          </section>
          <div className="student-profile-links">
            <Link to="/student/body">
              <Scale size={19} />
              <span>体测与目标</span>
              <ChevronRight size={16} />
            </Link>
            <Link to="/student/relationships">
              <UserRound size={19} />
              <span>我的教练</span>
              <ChevronRight size={16} />
            </Link>
            <button type="button" onClick={() => setAdvice(true)}>
              <MessageSquareText size={19} />
              <span>教练的资料建议</span>
              <ChevronRight size={16} />
            </button>
          </div>
        </>
      )}
      {editor && (
        <StudentProfileEditor
          key={editor.step}
          profile={editor.profile}
          step={editor.step}
          close={close}
          saved={(updated) => {
            cache.setQueryData(["student-profile", me.id], updated);
            void cache.invalidateQueries({
              queryKey: ["student-profile", me.id],
            });
            void cache.invalidateQueries({ queryKey: ["body", me.id] });
            void cache.invalidateQueries({ queryKey: ["progress", me.id] });
            setNotice(`${titles[editor.step]}已保存`);
            close();
          }}
          reload={async () => {
            const result = await query.refetch();
            return result.error ? undefined : result.data;
          }}
        />
      )}
      <Sheet open={avatar} onOpenChange={setAvatar}>
        <SheetContent
          side="bottom"
          className="student-sheet max-h-[90dvh] gap-0 rounded-t-3xl"
        >
          <SheetHeader>
            <SheetTitle>我的头像</SheetTitle>
            <SheetDescription>头像会随个人资料向当前教练展示</SheetDescription>
          </SheetHeader>
          <div className="student-avatar-editor">
            <ExistingAvatar accountId={me.id} editable compact />
          </div>
        </SheetContent>
      </Sheet>
      <Sheet
        open={advice}
        onOpenChange={(open) => {
          setAdvice(open);
          if (!open) {
            const next = new URLSearchParams(params);
            next.delete("advice");
            setParams(next, { replace: true });
          }
        }}
      >
        <SheetContent
          side="bottom"
          className="student-sheet max-h-[90dvh] gap-0 rounded-t-3xl"
        >
          <SheetHeader>
            <SheetTitle>教练的资料建议</SheetTitle>
            <SheetDescription>由你决定如何补充自己的资料</SheetDescription>
          </SheetHeader>
          <div
            className="student-profile-advice"
            onClick={(event) => {
              if ((event.target as HTMLElement).closest("a")) setAdvice(false);
            }}
          >
            {advice && <ProfileAdvice compact />}
          </div>
        </SheetContent>
      </Sheet>
      <Sheet
        open={!!readiness}
        onOpenChange={(open) => {
          if (!open) setReadiness(undefined);
        }}
      >
        <SheetContent
          side="bottom"
          className="student-sheet max-h-[85dvh] gap-0 rounded-t-3xl"
        >
          <SheetHeader>
            <SheetTitle>
              {readiness === "training" ? "训练" : "营养"}资料
            </SheetTitle>
            <SheetDescription>
              {readiness && profile?.readiness[readiness].ready
                ? "资料已齐全，可以查看教练交付的计划"
                : "补充这些信息，帮助教练了解你的情况"}
            </SheetDescription>
          </SheetHeader>
          <div className="student-readiness-body">
            {readiness &&
              profile &&
              (profile.readiness[readiness].ready ? (
                <div className="student-readiness-ready">
                  <Check size={30} />
                  <h2>资料已齐全</h2>
                  <Button variant="outline" asChild>
                    <Link
                      to="/student/calendar?view=plans"
                      onClick={() => setReadiness(undefined)}
                    >
                      查看教练计划
                      <ChevronRight size={16} />
                    </Link>
                  </Button>
                </div>
              ) : (
                profile.readiness[readiness].missingFields.map((field) => (
                  <button
                    key={field.path}
                    type="button"
                    onClick={() => open(field.step)}
                  >
                    <ClipboardList size={18} />
                    <span>{field.label}</span>
                    <ChevronRight size={16} />
                  </button>
                ))
              ))}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
