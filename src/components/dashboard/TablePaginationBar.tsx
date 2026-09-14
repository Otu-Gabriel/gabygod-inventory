"use client";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";

export const DEFAULT_TABLE_PAGE_SIZE = 10;
export const TABLE_PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

export function TablePaginationBar({
  page,
  totalPages,
  pageSize,
  onPageChange,
  onPageSizeChange,
  disabled = false,
  totalCount,
}: {
  page: number;
  totalPages: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  disabled?: boolean;
  totalCount?: number;
}) {
  const pages = Math.max(1, totalPages);
  const sizeOptions = TABLE_PAGE_SIZE_OPTIONS.includes(
    pageSize as (typeof TABLE_PAGE_SIZE_OPTIONS)[number]
  )
    ? TABLE_PAGE_SIZE_OPTIONS
    : ([pageSize, ...TABLE_PAGE_SIZE_OPTIONS].sort((a, b) => a - b) as number[]);

  return (
    <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <div className="flex items-center gap-2">
        <Label
          htmlFor="table-page-size"
          className="whitespace-nowrap text-[0.6875rem] text-muted-foreground sm:text-xs"
        >
          Rows per page
        </Label>
        <Select
          value={String(pageSize)}
          disabled={disabled}
          onValueChange={(value) => onPageSizeChange(Number(value))}
        >
          <SelectTrigger
            id="table-page-size"
            className="h-8 w-[4.75rem] min-h-[44px] text-xs sm:min-h-0"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {sizeOptions.map((size) => (
              <SelectItem key={size} value={String(size)}>
                {size}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {typeof totalCount === "number" ? (
          <span className="text-[0.6875rem] text-muted-foreground sm:text-xs">
            {totalCount} {totalCount === 1 ? "row" : "rows"}
          </span>
        ) : null}
      </div>
      <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-end">
        <Button
          variant="outline"
          size="sm"
          className="h-8 min-h-[44px] flex-1 px-2 text-xs sm:min-h-0 sm:flex-initial sm:px-2.5"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={disabled || page <= 1}
        >
          Previous
        </Button>
        <span className="shrink-0 text-center text-[0.6875rem] text-muted-foreground sm:text-xs">
          Page {page} of {pages}
        </span>
        <Button
          variant="outline"
          size="sm"
          className="h-8 min-h-[44px] flex-1 px-2 text-xs sm:min-h-0 sm:flex-initial sm:px-2.5"
          onClick={() => onPageChange(Math.min(pages, page + 1))}
          disabled={disabled || page >= pages}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
