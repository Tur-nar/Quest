"use client";

import type { ReactNode } from "react";
import { MotionConfig } from "framer-motion";
import { BrandMark } from "@/components/common/brand-mark";
import {
  DiagonalGlassBackdrop,
  type GlassAnchor,
} from "@/components/common/diagonal-glass-backdrop";
import { ThemeToggle } from "@/components/common/theme-toggle";

interface AuthShellProps {
  side: GlassAnchor;
  children: ReactNode;
}

export function AuthShell({ side, children }: AuthShellProps) {
  return (
    <MotionConfig reducedMotion="user">
      <div className="relative flex min-h-dvh flex-col overflow-x-clip">
        <DiagonalGlassBackdrop side={side} />

        <header className="flex w-full items-center justify-between px-6 py-5 sm:px-10">
          <BrandMark />
          <ThemeToggle />
        </header>

        <main className="flex flex-1 items-center justify-center px-5 pb-14 pt-4 sm:px-6">
          <div className="w-full max-w-sm bg-transparent">{children}</div>
        </main>

        <footer className="flex w-full items-center justify-between px-6 py-5 text-xs text-muted-foreground sm:px-10">
          <span>Private by default</span>
          <span>Goals, steps, and dated proof</span>
        </footer>
      </div>
    </MotionConfig>
  );
}
