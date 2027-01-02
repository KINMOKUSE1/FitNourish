import { Link } from "react-router";
import { createColumnHelper, type ReactTable } from "@tanstack/react-table";
import { CheckCircle, Circle, MoreHorizontal, X } from "lucide-react";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Input } from "./ui/input";
import { DataTableColumnHeader } from "./components/data-table-column-header";
import { DataTableFacetedFilter } from "./components/data-table-faceted-filter";
import type { TasksTableFeatures } from "./components/data-table-features";
import { DataTableViewOptions } from "./components/data-table-view-options";
import type { Student } from "./roster";

const readiness = [
  { value: "ready", label: "已齐全", icon: CheckCircle },
  { value: "missing", label: "待补充", icon: Circle },
];
const helper = createColumnHelper<TasksTableFeatures, Student>();
const studentURL = (s: Student, path: string) =>
  `/coach/students/${s.studentId}/${path}?relationshipId=${s.id}`;

function Actions({ student: s,onNote }: { student: Student,onNote?:(s:Student)=>void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-8 data-[state=open]:bg-muted"
        >
          <MoreHorizontal />
          <span className="sr-only">{s.name}的操作</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[160px]">
        <DropdownMenuItem asChild>
          <a href={studentURL(s, "profile")}>查看学员档案</a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={studentURL(s, "plans")}>计划与日历</a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={studentURL(s, "progress")}>查看进度</a>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {onNote?<DropdownMenuItem onSelect={()=>onNote(s)}>私人备注</DropdownMenuItem>:<DropdownMenuItem asChild><a href={`/coach/relationships/${s.id}/note`}>私人备注</a></DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function preparation(
  key: "training" | "nutrition",
  title: string,
  app: boolean,
) {
  return helper.accessor((s) => (s[key].ready ? "ready" : "missing"), {
    id: title,
    header: ({ column }) => (
      <DataTableColumnHeader
        column={column}
        title={title}
        className={!app && key === "nutrition" ? "w-[77px]" : undefined}
      />
    ),
    cell: ({ row }) => {
      const { ready, missingFields } = row.original[key];
      const { icon: Icon, label } = readiness[ready ? 0 : 1];
      const missing = missingFields.map((f) => f.label).join("、");
      return (
        <div
          className={
            key === "training"
              ? "flex w-[100px] items-center gap-2"
              : "flex items-center gap-2"
          }
          title={missing ? "缺少" + missing : undefined}
        >
          <Icon className="size-4 text-muted-foreground" />
          <span>{label}</span>
        </div>
      );
    },
    filterFn: (row, id, values: string[]) => values.includes(row.getValue(id)),
  });
}

export const makeColumns = (
  app = false,
  summary?: (s: Student) => React.ReactNode,
  onNote?:(s:Student)=>void,
) =>
  helper.columns([
    helper.display({
      id: "select",
      header: ({ table }) => (
        <Checkbox
          checked={
            table.getIsAllPageRowsSelected() ||
            (table.getIsSomePageRowsSelected() && "indeterminate")
          }
          onCheckedChange={(v) => table.toggleAllPageRowsSelected(!!v)}
          aria-label="全选本页"
          className="translate-y-[2px]"
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={(v) => row.toggleSelected(!!v)}
          aria-label={"选择" + row.original.name}
          className="translate-y-[2px]"
        />
      ),
      enableSorting: false,
      enableHiding: false,
    }),
    helper.accessor("name", {
      header: "学员",
      cell: ({ row }) =>
        app ? (
          <Link
            className="font-medium hover:underline block truncate max-w-32"
            to={studentURL(row.original, "overview")}
            title={row.original.name}
          >
            {row.original.name}
          </Link>
        ) : (
          <a
            className="block w-[80px] truncate hover:underline"
            href={studentURL(row.original, "profile")}
            title={row.original.name}
          >
            {row.original.name}
          </a>
        ),
      enableSorting: false,
      enableHiding: false,
      filterFn: (row, _id, search: string) =>
        [row.original.name, row.original.goal].some((text) =>
          text.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
        ),
    }),
    helper.accessor("goal", {
      id: "经验与目标",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="训练经验与主要目标" />
      ),
      cell: ({ row: { original: s } }) => (
        <div
          className={
            app
              ? "flex gap-2 max-w-[clamp(14rem,29vw,34rem)]"
              : "flex w-[612px] gap-2"
          }
        >
          {s.experience && (
            <Badge variant="outline" title="训练经验">
              {s.experience}
            </Badge>
          )}
          <span className="max-w-[500px] truncate font-medium" title={s.goal}>
            {s.goal}
          </span>
        </div>
      ),
      sortFn: (a, b) => a.original.goal.localeCompare(b.original.goal, "zh-CN"),
    }),
    preparation("training", "训练资料", app),
    preparation("nutrition", "营养资料", app),
    ...(summary
      ? [
          helper.display({
            id: "执行摘要",
            header: "近7日执行",
            cell: ({ row }) => summary(row.original),
          }),
        ]
      : []),
    helper.display({
      id: "actions",
      cell: ({ row }) => <Actions student={row.original} onNote={onNote}/>,
    }),
  ]);

export const columns = makeColumns();
export function toolbar(table: ReactTable<TasksTableFeatures, Student>) {
  const name = table.getColumn("name");
  return (
    <div className="flex items-center justify-between">
      <div className="flex flex-1 items-center gap-2">
        <Input
          aria-label="搜索学员或目标"
          placeholder="搜索学员或目标…"
          value={(name?.getFilterValue() as string) ?? ""}
          onChange={(e) => name?.setFilterValue(e.target.value)}
          className="h-8 w-[150px] lg:w-[250px]"
        />
        {["训练资料", "营养资料"].map((title) => (
          <DataTableFacetedFilter
            key={title}
            column={table.getColumn(title)}
            title={title}
            options={readiness}
          />
        ))}
        {table.state.columnFilters.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => table.resetColumnFilters()}
          >
            重置
            <X />
          </Button>
        )}
      </div>
      <div className="flex items-center gap-2">
        <DataTableViewOptions table={table} />
        <Button size="sm" asChild>
          <a href="/coach/invitations">邀请学员</a>
        </Button>
      </div>
    </div>
  );
}
