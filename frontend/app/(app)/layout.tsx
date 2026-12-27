import { Suspense, type ReactNode } from "react";
import Image from "next/image";
import { AppShell } from "@/components/common/app-shell";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate min-h-dvh w-full">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-20 overflow-hidden bg-black"
      >
        <Image
          src="/sep09.jpeg"
          alt=""
          fill
          preload
          sizes="100vw"
          className="object-cover object-center"
        />
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-white/65 backdrop-invert transition-[background-color,backdrop-filter] duration-300 dark:bg-black/65 dark:backdrop-invert-0"
      />

      <Suspense>
        <AppShell>{children}</AppShell>
      </Suspense>
    </div>
  );
}
