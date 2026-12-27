"use client";

import type { ReactNode } from "react";
import { SessionGuard } from "@/components/auth/session-guard";
import { AppSidebar } from "@/components/common/app-sidebar";
import { ThemeToggle } from "@/components/common/theme-toggle";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <SessionGuard mode="protected">
      <TooltipProvider>
        <div className="relative min-h-dvh w-full bg-transparent">
          <SidebarProvider className="relative z-10 bg-transparent">
            <AppSidebar />
            <SidebarInset className="bg-transparent">
              <header className="flex h-16 shrink-0 items-center justify-between px-4 sm:px-6">
                <SidebarTrigger
                  aria-label="Toggle sidebar"
                  className="size-9 rounded-full border border-border/70 bg-surface-field backdrop-blur-md hover:bg-accent/60"
                />
                <ThemeToggle />
              </header>
              <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 pb-12 pt-2 sm:px-8">
                {children}
              </main>
            </SidebarInset>
          </SidebarProvider>
        </div>
      </TooltipProvider>
    </SessionGuard>
  );
}
