import { chinese } from "../language"
import { type ReactTable, type RowData } from "@tanstack/react-table"
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react"

import { Button } from "../ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select"

import { type TasksTableFeatures } from "./data-table-features"

interface DataTablePaginationProps<TData extends RowData> {
  table: ReactTable<TasksTableFeatures, TData>
  initialPageSize?: number
}

export function DataTablePagination<TData extends RowData>({
  table,
  initialPageSize = 25,
}: DataTablePaginationProps<TData>) {
  const pageSizes = [
    ...new Set([
      10, 20, 25, 30, 40, 50,
      initialPageSize,
      table.state.pagination.pageSize,
    ]),
  ].sort((a, b) => a - b)
  return (
    <div className="flex items-center justify-between px-2">
      <div className="flex-1 text-sm text-muted-foreground">
        {chinese ? (
          <>
            已选 {table.getFilteredSelectedRowModel().rows.length} 人，共{" "}
            {table.getFilteredRowModel().rows.length} 人
          </>
        ) : (
          <>
            {table.getFilteredSelectedRowModel().rows.length} of{" "}
            {table.getFilteredRowModel().rows.length} row(s) selected.
          </>
        )}
      </div>
      <div className="flex items-center space-x-6 lg:space-x-8">
        <div className="flex items-center space-x-2">
          <p className="text-sm font-medium">
            {chinese ? "每页人数" : "Rows per page"}
          </p>
          <Select
            value={`${table.state.pagination.pageSize}`}
            onValueChange={(value) => {
              table.setPageSize(Number(value))
            }}
          >
            <SelectTrigger className="h-8 w-[70px]">
              <SelectValue placeholder={table.state.pagination.pageSize} />
            </SelectTrigger>
            <SelectContent side="top">
              {pageSizes.map((pageSize) => (
                <SelectItem key={pageSize} value={`${pageSize}`}>
                  {pageSize}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex w-[100px] items-center justify-center text-sm font-medium">
          {chinese ? (
            table.getPageCount() ? (
              <>
                第 {table.state.pagination.pageIndex + 1} /{" "}
                {table.getPageCount()} 页
              </>
            ) : (
              "共 0 页"
            )
          ) : (
            <>
              Page {table.state.pagination.pageIndex + 1} of{" "}
              {table.getPageCount()}
            </>
          )}
        </div>
        <div className="flex items-center space-x-2">
          <Button
            variant="outline"
            size="icon"
            className="hidden size-8 lg:flex"
            onClick={() => table.setPageIndex(0)}
            disabled={!table.getCanPreviousPage()}
          >
            <span className="sr-only">
              {chinese ? "第一页" : "Go to first page"}
            </span>
            <ChevronsLeft />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
          >
            <span className="sr-only">
              {chinese ? "上一页" : "Go to previous page"}
            </span>
            <ChevronLeft />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
          >
            <span className="sr-only">
              {chinese ? "下一页" : "Go to next page"}
            </span>
            <ChevronRight />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="hidden size-8 lg:flex"
            onClick={() => table.setPageIndex(table.getPageCount() - 1)}
            disabled={!table.getCanNextPage()}
          >
            <span className="sr-only">
              {chinese ? "最后一页" : "Go to last page"}
            </span>
            <ChevronsRight />
          </Button>
        </div>
      </div>
    </div>
  )
}
