"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { APP_ROUTES, AUTH_ROUTES } from "@/constants/routes";
import { useSession } from "@/hooks/auth/use-auth";

type GuardMode = "protected" | "onboarding" | "verify";

interface SessionGuardProps {
  mode: GuardMode;
  children: ReactNode;
}

export function SessionGuard({ mode, children }: SessionGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { data: user, isPending } = useSession();

  useEffect(() => {
    if (isPending) return;

    if (!user) {
      if (mode !== "verify") {
        const next = encodeURIComponent(pathname || APP_ROUTES.QUESTS);
        router.replace(`${AUTH_ROUTES.SIGN_IN}?next=${next}`);
      }
      return;
    }

    if (!user.emailVerified) {
      if (mode !== "verify") {
        router.replace(AUTH_ROUTES.VERIFY_EMAIL);
      }
      return;
    }

    if (!user.onboarded) {
      if (mode !== "onboarding") {
        router.replace(AUTH_ROUTES.ONBOARDING);
      }
      return;
    }

    if (mode !== "protected") {
      router.replace(APP_ROUTES.QUESTS);
    }
  }, [isPending, mode, pathname, router, user]);

  if (isPending) {
    return (
      <div
        className="flex min-h-dvh items-center justify-center"
        role="status"
        aria-live="polite"
      >
        <Loader2
          className="size-5 animate-spin text-muted-foreground"
          aria-hidden="true"
        />
        <span className="sr-only">Checking session</span>
      </div>
    );
  }

  if (mode === "protected" && (!user || !user.emailVerified || !user.onboarded)) {
    return null;
  }

  if (mode === "onboarding" && (!user || !user.emailVerified || user.onboarded)) {
    return null;
  }

  return <>{children}</>;
}
