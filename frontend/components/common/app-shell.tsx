"use client";

import { Fragment, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MotionConfig } from "framer-motion";
import { SessionGuard } from "@/components/auth/session-guard";
import { AppSidebar } from "@/components/common/app-sidebar";
import { LiquidGlass } from "@/components/common/liquid-glass";
import { ThemeToggle } from "@/components/common/theme-toggle";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { APP_ROUTES } from "@/constants/routes";

interface Crumb {
  label: string;
  href?: string;
}

const SEGMENT_LABELS: Record<string, string> = {
  quests: "Quests",
  trash: "Trash",
  today: "Today",
  timeline: "Timeline",
  settings: "Settings",
};

function buildBreadcrumbs(pathname: string): Crumb[] {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 0) {
    return [{ label: "Workspace" }, { label: "Quests" }];
  }

  const crumbs: Crumb[] = [{ label: "Workspace", href: APP_ROUTES.QUESTS }];

  segments.forEach((segment, index) => {
    const label =
      SEGMENT_LABELS[segment] ??
      segment.charAt(0).toUpperCase() + segment.slice(1).replace(/-/g, " ");
    const isLast = index === segments.length - 1;
    crumbs.push({
      label,
      href: isLast ? undefined : `/${segments.slice(0, index + 1).join("/")}`,
    });
  });

  return crumbs;
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const breadcrumbs = buildBreadcrumbs(pathname);

  return (
    <MotionConfig reducedMotion="user">
      <SessionGuard mode="protected">
        <TooltipProvider>
          <div className="relative min-h-dvh w-full bg-transparent">
            <SidebarProvider className="relative z-10 bg-transparent">
              <AppSidebar />
              <SidebarInset className="bg-transparent pt-2 pr-2">
                <LiquidGlass
                  radius={12}
                  bezel={20}
                  scale={76}
                  tint="default"
                  className="flex w-full flex-col overflow-hidden"
                >
                  <header className="flex h-16 shrink-0 items-center justify-between gap-3 px-4 sm:px-6">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <SidebarTrigger
                        aria-label="Toggle sidebar"
                        className="size-9 shrink-0 rounded-full border border-border/70 bg-surface-field backdrop-blur-md hover:bg-accent/60"
                      />
                      <Separator
                        orientation="vertical"
                        className="h-5 bg-border/60"
                      />
                      <Breadcrumb>
                        <BreadcrumbList>
                          {breadcrumbs.map((crumb, index) => {
                            const isLast = index === breadcrumbs.length - 1;
                            return (
                              <Fragment key={`${crumb.label}-${index}`}>
                                {index > 0 && <BreadcrumbSeparator />}
                                <BreadcrumbItem>
                                  {isLast || !crumb.href ? (
                                    <BreadcrumbPage className="font-medium">
                                      {crumb.label}
                                    </BreadcrumbPage>
                                  ) : (
                                    <BreadcrumbLink
                                      render={
                                        <Link
                                          href={crumb.href}
                                          prefetch={false}
                                        />
                                      }
                                    >
                                      {crumb.label}
                                    </BreadcrumbLink>
                                  )}
                                </BreadcrumbItem>
                              </Fragment>
                            );
                          })}
                        </BreadcrumbList>
                      </Breadcrumb>
                    </div>
                    <ThemeToggle />
                  </header>
                </LiquidGlass>
                <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 pb-12 pt-4 sm:px-8">
                  {children}
                </main>
              </SidebarInset>
            </SidebarProvider>
          </div>
        </TooltipProvider>
      </SessionGuard>
    </MotionConfig>
  );
}
