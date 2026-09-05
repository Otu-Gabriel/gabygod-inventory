"use client";

import { useState, type ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { dashboardSectionCardClass } from "@/lib/dashboard-card";

interface CollapsibleFilterPanelProps {
  children: ReactNode;
  title?: string;
  activeCount?: number;
  className?: string;
  /** Use inside table card headers (no extra card wrapper). */
  embedded?: boolean;
}

export function CollapsibleFilterPanel({
  children,
  title = "Filters",
  activeCount = 0,
  className,
  embedded = false,
}: CollapsibleFilterPanelProps) {
  const [open, setOpen] = useState(false);

  const toggleButton = (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className={cn(
        "h-8 w-full justify-between px-2.5 text-xs",
        !embedded && "sm:w-auto sm:min-w-[9.5rem]"
      )}
      onClick={() => setOpen((prev) => !prev)}
      aria-expanded={open}
    >
      <span className="flex items-center gap-1.5">
        <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>{title}</span>
        {activeCount > 0 ? (
          <Badge variant="secondary" className="h-4 px-1 text-[0.6rem]">
            {activeCount}
          </Badge>
        ) : null}
      </span>
      <ChevronDown
        className={cn(
          "h-3.5 w-3.5 shrink-0 transition-transform",
          open && "rotate-180"
        )}
        aria-hidden
      />
    </Button>
  );

  if (embedded) {
    return (
      <div
        className={cn(
          "space-y-2 border-t border-border/60 pt-2",
          className
        )}
      >
        {toggleButton}
        {open ? <div>{children}</div> : null}
      </div>
    );
  }

  return (
    <Card className={cn(dashboardSectionCardClass, "bg-card", className)}>
      <CardContent className="space-y-2 p-2.5 sm:p-3">
        {toggleButton}
        {open ? children : null}
      </CardContent>
    </Card>
  );
}
