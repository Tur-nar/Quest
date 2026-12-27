"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, MailCheck, XCircle } from "lucide-react";
import { AuthShell } from "@/components/common/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { APP_ROUTES, AUTH_ROUTES } from "@/constants/routes";
import {
  useResendVerificationEmail,
  useSession,
  useSignOut,
  useVerifyEmail,
} from "@/hooks/auth/use-auth";

const RESEND_COOLDOWN_SECONDS = 60;

export function VerifyEmailView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const { data: user, isPending: isSessionPending } = useSession();
  const { mutate: verifyEmail } = useVerifyEmail();
  const { mutate: resendEmail, isPending: isResending } =
    useResendVerificationEmail();
  const { mutate: signOut, isPending: isSigningOut } = useSignOut();

  const [emailInput, setEmailInput] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [verifyState, setVerifyState] = useState<
    "idle" | "verifying" | "success" | "error"
  >(token ? "verifying" : "idle");
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const attemptedTokenRef = useRef<string | null>(null);

  useEffect(() => {
    if (!token || attemptedTokenRef.current === token) return;
    attemptedTokenRef.current = token;
    verifyEmail(token, {
      onSuccess: () => {
        setVerifyState("success");
        setTimeout(() => {
          router.replace(AUTH_ROUTES.ONBOARDING);
        }, 600);
      },
      onError: (error: Error) => {
        setVerifyState("error");
        setVerifyError(
          error.message || "This verification link is invalid or expired.",
        );
      },
    });
  }, [router, token, verifyEmail]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    if (token || isSessionPending || !user) return;
    if (user.emailVerified) {
      router.replace(
        user.onboarded ? APP_ROUTES.QUESTS : AUTH_ROUTES.ONBOARDING,
      );
    }
  }, [isSessionPending, router, token, user]);

  const targetEmail = (user?.email ?? emailInput).trim();

  const handleResend = () => {
    if (!targetEmail) {
      toast.add({
        title: "Enter your email address first.",
        type: "error",
      });
      return;
    }

    resendEmail(targetEmail, {
      onSuccess: () => {
        setCooldown(RESEND_COOLDOWN_SECONDS);
        toast.add({
          title: "Verification link sent. Check your inbox.",
          type: "success",
        });
      },
      onError: (error: Error) => {
        toast.add({
          title: error.message || "Could not resend verification email.",
          type: "error",
        });
      },
    });
  };

  return (
    <AuthShell side="left">
      <div className="flex flex-col items-center gap-5 text-center">
        {verifyState === "verifying" && (
          <>
            <Loader2
              className="size-10 animate-spin text-primary"
              aria-hidden="true"
            />
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                Verifying your email
              </h1>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Hold on while we confirm your link.
              </p>
            </div>
          </>
        )}

        {verifyState === "success" && (
          <>
            <CheckCircle2
              className="size-10 text-success"
              aria-hidden="true"
            />
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                Email verified
              </h1>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Taking you to your quick setup.
              </p>
            </div>
          </>
        )}

        {(verifyState === "idle" || verifyState === "error") && (
          <>
            {verifyState === "error" ? (
              <XCircle
                className="size-10 text-destructive"
                aria-hidden="true"
              />
            ) : (
              <MailCheck className="size-10 text-primary" aria-hidden="true" />
            )}

            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                {verifyState === "error"
                  ? "Link expired or invalid"
                  : "Check your email"}
              </h1>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {verifyState === "error"
                  ? verifyError
                  : user?.email
                    ? `We sent a confirmation link to ${user.email}. Click it to unlock Quest.`
                    : "Enter your email below to request a fresh confirmation link."}
              </p>
            </div>

            {!user?.email && (
              <div className="w-full space-y-1.5 text-left">
                <Label htmlFor="verify-email-input">Email</Label>
                <Input
                  id="verify-email-input"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  className="h-11 bg-surface-field backdrop-blur-md"
                />
              </div>
            )}

            <Button
              type="button"
              size="lg"
              disabled={isResending || cooldown > 0}
              onClick={handleResend}
              className="h-11 w-full rounded-lg text-sm font-medium"
            >
              {isResending && (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              )}
              {cooldown > 0
                ? `Resend in ${cooldown}s`
                : "Resend verification email"}
            </Button>

            <div className="flex items-center gap-4 text-sm">
              {user ? (
                <button
                  type="button"
                  disabled={isSigningOut}
                  onClick={() =>
                    signOut(undefined, {
                      onSuccess: () => router.replace(AUTH_ROUTES.SIGN_IN),
                    })
                  }
                  className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Use a different email
                </button>
              ) : (
                <Link
                  href={AUTH_ROUTES.SIGN_IN}
                  prefetch={false}
                  className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Back to sign in
                </Link>
              )}
            </div>
          </>
        )}
      </div>
    </AuthShell>
  );
}
