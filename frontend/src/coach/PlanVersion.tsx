import { useState } from "react";
import { Link } from "react-router";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  MoreHorizontal,
  Utensils,
  CalendarDays,
  Layers3,
} from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Badge } from "../../preview/ui/badge";
import { Card } from "../../preview/ui/card";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../../preview/ui/popover";

import { ScrollArea } from "../../preview/ui/scroll-area";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "../../preview/ui/select";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "../../preview/ui/sheet";
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "../../preview/ui/table";
import { VersionActions } from "../plans/VersionActions";
import { businessToday, type Version } from "../plans/types";
import { foodStates, formatted } from "../plans/nutrition-types";
import { assetFor } from "../library/LibraryBrowse";
import type { components } from "../api.generated";
import { ErrorNotice } from "../requests";

type Workout = components["schemas"]["WorkoutView"];
type Meal = components["schemas"]["MealView"];
function Media({ name, food = false }: { name: string; food?: boolean }) {
  const asset = assetFor(name);
  const Icon = food ? Utensils : Dumbbell;
  return (
    <span
      className={"version-item-media" + (food ? " version-food-image" : "")}
    >
      {asset ? (
        <img src={asset.images[0]} alt="" loading="lazy" />
      ) : (
        <Icon size={21} aria-hidden="true" />
      )}
    </span>
  );
}
export function TrainingSession({
  workout,
  hideHeading = false,
}: {
  workout: Workout;
  hideHeading?: boolean;
}) {
  const [selected, select] = useState<number>();
  const current =
    workout.exercises.find((exercise) => exercise.exerciseOrder === selected) ||
    workout.exercises[0];
  return (
    <Card className="version-session-browser gap-0 py-0 shadow-none">
      {!hideHeading && (
        <header className="version-session-heading">
          <Dumbbell size={16} aria-hidden="true" />
          <h2 title={workout.title}>{workout.title}</h2>
          <span>
            {workout.exercises.length} 动作 ·{" "}
            {workout.exercises.reduce(
              (sum, exercise) => sum + exercise.sets.length,
              0,
            )}{" "}
            组
          </span>
        </header>
      )}
      {current ? (
        <div className="version-exercise-layout">
          <ScrollArea className="version-exercise-scroll">
            <nav aria-label="选择计划动作">
              {workout.exercises.map((exercise) => (
                <button
                  type="button"
                  key={exercise.exerciseOrder}
                  aria-pressed={
                    current.exerciseOrder === exercise.exerciseOrder
                  }
                  onClick={() => select(exercise.exerciseOrder)}
                >
                  <Media name={exercise.name} />
                  <span>
                    <strong>{exercise.name}</strong>
                    <small>{exercise.sets.length} 组</small>
                  </span>
                </button>
              ))}
            </nav>
          </ScrollArea>
          <ScrollArea className="version-detail-scroll">
            <div className="version-exercise-detail">
              <header>
                <span className="version-action-number">
                  {String(current.exerciseOrder).padStart(2, "0")}
                </span>
                <h3>{current.name}</h3>
              </header>
              {current.instructions && (
                <p className="version-exercise-cue">{current.instructions}</p>
              )}
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>组次</TableHead>
                    {current.measureKind === "weighted_reps" && (
                      <TableHead className="text-right">重量</TableHead>
                    )}
                    <TableHead className="text-right">
                      {current.measureKind === "timed" ? "时长" : "次数"}
                    </TableHead>
                    <TableHead className="text-right">休息</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {current.sets.map((set) => (
                    <TableRow key={set.id}>
                      <TableCell className="text-muted-foreground">
                        {String(set.setNo).padStart(2, "0")}
                      </TableCell>
                      {current.measureKind === "weighted_reps" && (
                        <TableCell className="text-right">
                          {set.kg != null ? set.kg + " kg" : "—"}
                        </TableCell>
                      )}
                      <TableCell className="text-right font-medium">
                        {current.measureKind === "timed"
                          ? set.seconds != null
                            ? set.seconds + " 秒"
                            : "—"
                          : set.reps != null
                            ? set.reps + " 次"
                            : "—"}
                      </TableCell>
                      <TableCell className="text-right text-muted-foreground">
                        {set.restSeconds} 秒
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </ScrollArea>
        </div>
      ) : (
        <div className="version-content-empty">
          <Dumbbell size={24} aria-hidden="true" />
          <span>当天暂无动作</span>
        </div>
      )}
    </Card>
  );
}
export function NutritionPlan({
  meals,
  energy,
  hideHeading = false,
}: {
  meals: Meal[];
  energy: number;
  hideHeading?: boolean;
}) {
  const [selection, select] = useState("");
  const current = meals.find((meal) => meal.id === selection) || meals[0];
  return (
    <Card className="version-session-browser gap-0 py-0 shadow-none">
      {!hideHeading && (
        <header className="version-session-heading">
          <Utensils size={16} aria-hidden="true" />
          <h2>营养安排</h2>
          <span>目标 {formatted(energy, true)} kcal</span>
        </header>
      )}
      {current ? (
        <div className="version-exercise-layout">
          <ScrollArea className="version-exercise-scroll">
            <nav aria-label="选择计划餐次">
              {meals.map((meal) => (
                <button
                  type="button"
                  key={meal.id}
                  aria-pressed={current.id === meal.id}
                  onClick={() => select(meal.id)}
                >
                  <span className="version-item-media">
                    <Utensils size={20} aria-hidden="true" />
                  </span>
                  <span>
                    <strong>{meal.name}</strong>
                    <small>
                      {formatted(meal.planned.energyKcal, true)} kcal
                    </small>
                  </span>
                </button>
              ))}
            </nav>
          </ScrollArea>
          <ScrollArea className="version-detail-scroll">
            <div className="version-exercise-detail">
              <div className="version-meal-heading">
                <h3>{current.name}</h3>
                <strong>
                  {formatted(current.planned.energyKcal, true)}
                  <small> kcal</small>
                </strong>
              </div>
              <div className="version-meal-macros">
                {(
                  [
                    ["proteinG", "蛋白质"],
                    ["fatG", "脂肪"],
                    ["carbohydrateG", "碳水"],
                  ] as const
                ).map(([key, label]) => (
                  <span key={key}>
                    <small>{label}</small>
                    <strong>
                      {formatted(current.planned[key])}
                      <small> g</small>
                    </strong>
                  </span>
                ))}
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>食物</TableHead>
                    <TableHead className="text-right">份量</TableHead>
                    <TableHead className="text-right">能量</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {current.items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <span className="version-food-name">
                          <Media name={item.name} food />
                          <span>
                            <strong>{item.name}</strong>
                            <small>{foodStates[item.state]}</small>
                          </span>
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        {formatted(item.grams)} g
                      </TableCell>
                      <TableCell className="text-right">
                        {formatted(item.planned.energyKcal, true)} kcal
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </ScrollArea>
        </div>
      ) : (
        <div className="version-content-empty">
          <Utensils size={24} aria-hidden="true" />
          <span>当天暂无餐次</span>
        </div>
      )}
    </Card>
  );
}
export function CoachPlanVersion({
  version,
  reload,
  denied,
  error,
}: {
  version: Version;
  reload: () => Promise<unknown>;
  denied: (error: unknown) => void;
  error?: unknown;
}) {
  const [chosen, choose] = useState(""),
    [session, selectSession] = useState(""),
    [actions, setActions] = useState(false);
  const dates = Array.from(
    new Set(
      version.kind === "training"
        ? version.workouts.map((workout) => workout.day)
        : version.days.map((day) => day.day),
    ),
  ).sort();
  const date = dates.includes(chosen)
    ? chosen
    : dates.includes(businessToday())
      ? businessToday()
      : dates[0];
  const index = dates.indexOf(date);
  const workouts =
    version.kind === "training"
      ? version.workouts.filter((workout) => workout.day === date)
      : [];
  const workout = workouts.find((item) => item.id === session) || workouts[0];
  const nutrition =
    version.kind === "nutrition"
      ? version.days.find((day) => day.day === date)
      : undefined;
  const profile = version.profileSnapshot;
  const studentPlans =
    "/coach/students/" +
    version.studentId +
    "/plans?relationshipId=" +
    version.relationshipId;
  return (
    <section className="version-browser">
      <header className="version-browser-heading">
        <div>
          <h1 title={version.name}>{version.name}</h1>
          <span>
            {profile.basic.displayName || "学员"}
            <span aria-hidden="true"> · </span>
            {version.start} — {version.end}
          </span>
        </div>
        <div>
          <Button asChild variant="ghost" size="sm">
            <Link to={studentPlans}>
              <ArrowLeft aria-hidden="true" />
              学员计划
            </Link>
          </Button>
          <Button variant="outline" size="sm" onClick={() => setActions(true)}>
            <MoreHorizontal aria-hidden="true" />
            调整计划
          </Button>
        </div>
      </header>
      <ErrorNotice error={error} />
      <div className="version-browser-toolbar">
        <Badge variant="outline">
          {version.kind === "training" ? "训练版本" : "营养版本"}
        </Badge>
        <div className="version-date-controls">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="上一个安排日期"
            disabled={index <= 0}
            onClick={() => {
              choose(dates[index - 1]);
              selectSession("");
            }}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          {date && (
            <Select
              value={date}
              onValueChange={(value) => {
                choose(value);
                selectSession("");
              }}
            >
              <SelectTrigger size="sm" aria-label="选择安排日期">
                <CalendarDays size={14} aria-hidden="true" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {dates.map((day) => (
                  <SelectItem key={day} value={day}>
                    {day.slice(5).replace("-", "月")}日 · 周
                    {"日一二三四五六"[new Date(day + "T12:00:00Z").getUTCDay()]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="下一个安排日期"
            disabled={index < 0 || index >= dates.length - 1}
            onClick={() => {
              choose(dates[index + 1]);
              selectSession("");
            }}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
        <span className="version-arrangement-count">
          {dates.length} 个安排日
        </span>
        {workouts.length > 1 && (
          <Select value={workout?.id} onValueChange={selectSession}>
            <SelectTrigger size="sm" aria-label="选择当天训练">
              <Layers3 size={14} aria-hidden="true" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {workouts.map((item) => (
                <SelectItem value={item.id} key={item.id}>
                  {item.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <span className="version-published">
          交付于{" "}
          {new Date(version.publishedAt).toLocaleDateString("zh-CN", {
            timeZone: "Asia/Shanghai",
          })}
        </span>
      </div>
      {workout ? (
        <TrainingSession key={workout.id} workout={workout} />
      ) : nutrition ? (
        <NutritionPlan
          key={nutrition.id}
          meals={nutrition.meals}
          energy={nutrition.targets.energyKcal}
        />
      ) : (
        <Card className="version-session-browser gap-0 py-0 shadow-none">
          <div className="version-content-empty">
            <CalendarDays size={24} aria-hidden="true" />
            <span>此版本暂无安排</span>
          </div>
        </Card>
      )}
      <footer className="version-browser-footer">
        <PopoverSnapshot version={version} />
        <span>
          {version.effectiveFrom && version.effectiveTo
            ? "生效范围 " + version.effectiveFrom + " — " + version.effectiveTo
            : "无生效安排"}
        </span>
      </footer>
      <Sheet open={actions} onOpenChange={setActions}>
        <SheetContent className="desk plan-adjustment-sheet w-full gap-0 overflow-hidden sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>调整计划</SheetTitle>
            <SheetDescription className="sr-only">
              选择复制为草稿或停止后续安排
            </SheetDescription>
          </SheetHeader>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 pb-5">
            <VersionActions
              key={version.id}
              version={version}
              reload={reload}
              denied={denied}
              compact
            />
          </div>
        </SheetContent>
      </Sheet>
    </section>
  );
}
function PopoverSnapshot({ version }: { version: Version }) {
  const profile = version.profileSnapshot;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm">
          交付时资料
          <ChevronRight size={13} aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="desk w-72" align="start">
        <div className="version-profile-snapshot">
          <strong>{profile.basic.displayName || "学员"}</strong>
          <div>
            <span>体重</span>
            <span>
              {profile.basic.weightKg != null
                ? profile.basic.weightKg + " kg"
                : "—"}
            </span>
          </div>
          <div>
            <span>目标</span>
            <span>{profile.goal.primaryGoal || "—"}</span>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
