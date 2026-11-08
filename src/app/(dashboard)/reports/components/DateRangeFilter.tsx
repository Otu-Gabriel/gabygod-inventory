"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";

interface DateRangeFilterProps {
  startDate: string;
  endDate: string;
  onStartDateChange: (date: string) => void;
  onEndDateChange: (date: string) => void;
  onClear: () => void;
}

function localYmd(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function shiftLocalDate(days: number) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return localYmd(date);
}

export function DateRangeFilter({
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
  onClear,
}: DateRangeFilterProps) {
  const hasDates = Boolean(startDate || endDate);
  const today = shiftLocalDate(0);

  const setRange = (start: string, end: string) => {
    onStartDateChange(start);
    onEndDateChange(end);
  };

  const presets = [
    { id: "today", label: "Today", start: today, end: today },
    {
      id: "7",
      label: "Last 7 days",
      start: shiftLocalDate(-7),
      end: today,
    },
    {
      id: "30",
      label: "Last 30 days",
      start: shiftLocalDate(-30),
      end: today,
    },
    {
      id: "year",
      label: "Last year",
      start: shiftLocalDate(-365),
      end: today,
    },
  ] as const;

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:flex-nowrap lg:items-center lg:gap-3">
      <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
        {presets.map((preset) => {
          const active = startDate === preset.start && endDate === preset.end;
          return (
            <Button
              key={preset.id}
              type="button"
              variant={active ? "default" : "outline"}
              size="sm"
              className="h-9 text-xs"
              onClick={() => setRange(preset.start, preset.end)}
            >
              {preset.label}
            </Button>
          );
        })}
      </div>

      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:gap-3 lg:ml-auto lg:shrink-0">
        <div className="flex min-w-0 items-center gap-2">
          <Label
            htmlFor="startDate"
            className="w-10 shrink-0 text-xs text-muted-foreground sm:w-auto"
          >
            From
          </Label>
          <Input
            id="startDate"
            type="date"
            value={startDate}
            onChange={(e) => onStartDateChange(e.target.value)}
            className="h-9 w-full min-w-0 sm:w-[10.75rem]"
          />
        </div>
        <div className="flex min-w-0 items-center gap-2">
          <Label
            htmlFor="endDate"
            className="w-10 shrink-0 text-xs text-muted-foreground sm:w-auto"
          >
            To
          </Label>
          <Input
            id="endDate"
            type="date"
            value={endDate}
            onChange={(e) => onEndDateChange(e.target.value)}
            className="h-9 w-full min-w-0 sm:w-[10.75rem]"
          />
        </div>
        {hasDates ? (
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-9 w-9 shrink-0 self-end sm:self-auto"
            onClick={onClear}
            title="Clear dates"
          >
            <X className="h-4 w-4" />
          </Button>
        ) : null}
      </div>
    </div>
  );
}
