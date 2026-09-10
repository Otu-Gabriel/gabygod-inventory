"use client";

import type { ReactNode } from "react";
import { ConfirmProvider } from "@/components/confirm/ConfirmProvider";
import { SidebarProvider } from "./SidebarContext";

export function DashboardProviders({ children }: { children: ReactNode }) {
  return (
    <ConfirmProvider>
      <SidebarProvider>{children}</SidebarProvider>
    </ConfirmProvider>
  );
}
