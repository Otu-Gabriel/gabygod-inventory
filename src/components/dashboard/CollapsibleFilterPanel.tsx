"use client";

import { useEffect, useState, type ReactNode } from "react";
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
  const [isDesktop, setIsDesktop] = useState(true);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const sync = () => {
      const desktop = mq.matches;
      setIsDesktop(desktop);
      setOpen(desktop);
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const showContent = isDesktop || open;

  const toggleButton = !isDesktop ? (
    <Button
      type="button"
      variant="outline"
      className="h-10 w-full justify-between md:hidden"
      onClick={() => setOpen((prev) => !prev)}
      aria-expanded={open}
    >
      <span className="flex items-center gap-2">
        <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden />
        <span>{title}</span>
        {activeCount > 0 ? (
          <Badge variant="secondary" className="h-5 px-1.5 text-[0.65rem]">
            {activeCount}
          </Badge>
        ) : null}
      </span>
      <ChevronDown
        className={cn(
          "h-4 w-4 shrink-0 transition-transform",
          open && "rotate-180"
        )}
        aria-hidden
      />
    </Button>
  ) : null;

  if (embedded) {
    return (
      <div className={cn("space-y-3 border-t border-border/60 pt-4", className)}>
        {toggleButton}
        {showContent ? <div>{children}</div> : null}
      </div>
    );
  }

  return (
    <Card className={cn(dashboardSectionCardClass, "bg-card", className)}>
      <CardContent className="space-y-3 p-4 sm:p-6">
        {toggleButton}
        {showContent ? children : null}
      </CardContent>
    </Card>
  );
}
