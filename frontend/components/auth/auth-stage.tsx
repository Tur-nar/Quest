"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion } from "framer-motion";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { AuthShell } from "@/components/common/auth-shell";
import { LiquidGlass } from "@/components/common/liquid-glass";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { APP_ROUTES, AUTH_ROUTES } from "@/constants/routes";
import {
  useAuthConfig,
  useSignInEmail,
  useSignInGoogle,
  useSignUpEmail,
} from "@/hooks/auth/use-auth";
import { getSafeNext } from "@/lib/auth/safe-next";
import {
  signInSchema,
  signUpSchema,
  type SignInValues,
  type SignUpValues,
} from "@/types/auth.types";

type AuthMode = "sign-in" | "sign-up";

const ERROR_MESSAGES: Record<string, string> = {
  email_not_verified_link:
    "An account with this email already exists and is not verified yet. Sign in with your password and verify your email first.",
  google_auth_failed:
    "Google sign in could not be completed. Try again or use email and password.",
  account_not_linked:
    "This email is already registered with a password. Sign in with your password first to verify ownership.",
};

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function AuthStage({ initialMode }: { initialMode: AuthMode }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [showSignInPassword, setShowSignInPassword] = useState(false);
  const [showSignUpPassword, setShowSignUpPassword] = useState(false);

  const rawNext = searchParams.get("next");
  const safeNext = getSafeNext(rawNext, APP_ROUTES.QUESTS);
  const errorParam = searchParams.get("error");
  const bannerError = errorParam
    ? (ERROR_MESSAGES[errorParam] ??
      "Sign in could not be completed. Please try again.")
    : null;

  const { data: authConfig } = useAuthConfig();
  const { mutate: signIn, isPending: isSigningIn } = useSignInEmail();
  const { mutate: signUp, isPending: isSigningUp } = useSignUpEmail();
  const { mutate: signInGoogle, isPending: isGooglePending } =
    useSignInGoogle();

  const signInForm = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });

  const signUpForm = useForm<SignUpValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { name: "", email: "", password: "", confirmPassword: "" },
  });

  useEffect(() => {
    const syncFromPath = () => {
      const path = window.location.pathname;
      if (path === AUTH_ROUTES.SIGN_UP) {
        setMode("sign-up");
      } else if (path === AUTH_ROUTES.SIGN_IN) {
        setMode("sign-in");
      }
    };
    window.addEventListener("popstate", syncFromPath);
    return () => window.removeEventListener("popstate", syncFromPath);
  }, []);

  const handleSwitchMode = (nextMode: AuthMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    const targetPath =
      nextMode === "sign-in" ? AUTH_ROUTES.SIGN_IN : AUTH_ROUTES.SIGN_UP;
    const query = rawNext ? `?next=${encodeURIComponent(rawNext)}` : "";
    window.history.replaceState(null, "", `${targetPath}${query}`);
  };

  const handleSignInSubmit = (values: SignInValues) => {
    signIn(values, {
      onSuccess: (data) => {
        const user = data?.user as
          | { emailVerified?: boolean; onboarded?: boolean }
          | undefined;
        if (user && !user.emailVerified) {
          router.replace(AUTH_ROUTES.VERIFY_EMAIL);
          return;
        }
        if (user && !user.onboarded) {
          router.replace(AUTH_ROUTES.ONBOARDING);
          return;
        }
        router.replace(safeNext);
      },
      onError: (error: Error) => {
        toast.add({
          title: error.message || "Could not sign in.",
          type: "error",
        });
      },
    });
  };

  const handleSignUpSubmit = (values: SignUpValues) => {
    signUp(values, {
      onSuccess: () => {
        toast.add({
          title: "Account created. Check your email to verify.",
          type: "success",
        });
        router.replace(AUTH_ROUTES.VERIFY_EMAIL);
      },
      onError: (error: Error) => {
        toast.add({
          title: error.message || "Could not create your account.",
          type: "error",
        });
      },
    });
  };

  const handleGoogleSignIn = () => {
    signInGoogle(rawNext, {
      onError: (error: Error) => {
        toast.add({
          title: error.message || "Could not start Google sign in.",
          type: "error",
        });
      },
    });
  };

  const busy = isSigningIn || isSigningUp || isGooglePending;

  return (
    <AuthShell side={mode === "sign-in" ? "left" : "right"}>
      <div className="flex flex-col gap-6 bg-transparent">
        {/* Reusable Liquid Glass pill switch */}
        <LiquidGlass
          radius={999}
          bezel={22}
          scale={72}
          tint="subtle"
          role="tablist"
          aria-label="Choose sign in or sign up"
          className="grid grid-cols-2 p-1"
        >
          {(["sign-in", "sign-up"] as const).map((tab) => {
            const active = mode === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSwitchMode(tab)}
                className={`relative z-10 min-h-10 rounded-full text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${active
                  ? "text-primary-foreground"
                  : "text-foreground/75 hover:text-foreground"
                  }`}
              >
                {active && (
                  <motion.span
                    layoutId="auth-mode-pill"
                    transition={{ type: "spring", stiffness: 360, damping: 32 }}
                    className="absolute inset-0 -z-10 rounded-full bg-primary shadow-sm"
                  />
                )}
                {tab === "sign-in" ? "Sign in" : "Sign up"}
              </button>
            );
          })}
        </LiquidGlass>

        <div className="text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {mode === "sign-in" ? "Welcome back" : "Create your Quest account"}
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {mode === "sign-in"
              ? "Pick up your quests where you left off."
              : "Keep your goals, steps, and dated notes in one private space."}
          </p>
        </div>

        {bannerError && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive backdrop-blur-sm"
          >
            {bannerError}
          </p>
        )}

        <AnimatePresence mode="wait" initial={false}>
          {mode === "sign-in" ? (
            <motion.form
              key="sign-in-form"
              initial={{ opacity: 0, x: -18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 18 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              onSubmit={signInForm.handleSubmit(handleSignInSubmit)}
              noValidate
              className="flex flex-col gap-4 bg-transparent"
            >
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="sign-in-email">Email</Label>
                <Input
                  id="sign-in-email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  className="h-11 border-border/80 bg-surface-field backdrop-blur-md"
                  aria-invalid={Boolean(signInForm.formState.errors.email)}
                  {...signInForm.register("email")}
                />
                {signInForm.formState.errors.email && (
                  <p role="alert" className="text-xs text-destructive">
                    {signInForm.formState.errors.email.message}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="sign-in-password">Password</Label>
                  <Link
                    href={AUTH_ROUTES.FORGOT_PASSWORD}
                    prefetch={false}
                    className="text-xs font-medium text-primary-text underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Input
                    id="sign-in-password"
                    type={showSignInPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Your password"
                    className="h-11 border-border/80 bg-surface-field pr-11 backdrop-blur-md"
                    aria-invalid={Boolean(signInForm.formState.errors.password)}
                    {...signInForm.register("password")}
                  />
                  <button
                    type="button"
                    onClick={() => setShowSignInPassword((v) => !v)}
                    aria-label={
                      showSignInPassword ? "Hide password" : "Show password"
                    }
                    className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {showSignInPassword ? (
                      <EyeOff className="size-4" aria-hidden="true" />
                    ) : (
                      <Eye className="size-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {signInForm.formState.errors.password && (
                  <p role="alert" className="text-xs text-destructive">
                    {signInForm.formState.errors.password.message}
                  </p>
                )}
              </div>

              <Button
                type="submit"
                size="lg"
                disabled={busy}
                className="mt-1 h-11 w-full rounded-lg text-sm font-medium hover:bg-primary/90"
              >
                {isSigningIn && (
                  <Loader2
                    className="size-4 animate-spin"
                    aria-hidden="true"
                  />
                )}
                Sign in
              </Button>
            </motion.form>
          ) : (
            <motion.form
              key="sign-up-form"
              initial={{ opacity: 0, x: 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -18 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              onSubmit={signUpForm.handleSubmit(handleSignUpSubmit)}
              noValidate
              className="flex flex-col gap-4 bg-transparent"
            >
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="sign-up-name">Name</Label>
                <Input
                  id="sign-up-name"
                  type="text"
                  autoComplete="name"
                  placeholder="Your name"
                  className="h-11 border-border/80 bg-surface-field backdrop-blur-md"
                  aria-invalid={Boolean(signUpForm.formState.errors.name)}
                  {...signUpForm.register("name")}
                />
                {signUpForm.formState.errors.name && (
                  <p role="alert" className="text-xs text-destructive">
                    {signUpForm.formState.errors.name.message}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="sign-up-email">Email</Label>
                <Input
                  id="sign-up-email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  className="h-11 border-border/80 bg-surface-field backdrop-blur-md"
                  aria-invalid={Boolean(signUpForm.formState.errors.email)}
                  {...signUpForm.register("email")}
                />
                {signUpForm.formState.errors.email && (
                  <p role="alert" className="text-xs text-destructive">
                    {signUpForm.formState.errors.email.message}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="sign-up-password">Password</Label>
                <div className="relative">
                  <Input
                    id="sign-up-password"
                    type={showSignUpPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="At least 8 characters"
                    className="h-11 border-border/80 bg-surface-field pr-11 backdrop-blur-md"
                    aria-invalid={Boolean(signUpForm.formState.errors.password)}
                    {...signUpForm.register("password", {
                      deps: ["confirmPassword"],
                    })}
                  />
                  <button
                    type="button"
                    onClick={() => setShowSignUpPassword((v) => !v)}
                    aria-label={
                      showSignUpPassword ? "Hide password" : "Show password"
                    }
                    className="absolute cursor-pointer inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {showSignUpPassword ? (
                      <EyeOff className="size-4" aria-hidden="true" />
                    ) : (
                      <Eye className="size-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {signUpForm.formState.errors.password && (
                  <p role="alert" className="text-xs text-destructive">
                    {signUpForm.formState.errors.password.message}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="sign-up-confirm-password">Confirm password</Label>
                <div className="relative">
                  <Input
                    id="sign-up-confirm-password"
                    type={showSignUpPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Repeat your password"
                    className="h-11 border-border/80 bg-surface-field backdrop-blur-md"
                    aria-invalid={Boolean(
                      signUpForm.formState.errors.confirmPassword,
                    )}
                    {...signUpForm.register("confirmPassword")}
                  />
                  <button
                    type="button"
                    onClick={() => setShowSignUpPassword((v) => !v)}
                    aria-label={
                      showSignUpPassword ? "Hide password" : "Show password"
                    }
                    className="absolute cursor-pointer inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {showSignUpPassword ? (
                      <EyeOff className="size-4" aria-hidden="true" />
                    ) : (
                      <Eye className="size-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {signUpForm.formState.errors.confirmPassword && (
                  <p role="alert" className="text-xs text-destructive">
                    {signUpForm.formState.errors.confirmPassword.message}
                  </p>
                )}
              </div>

              <Button
                type="submit"
                size="lg"
                disabled={busy}
                className="mt-1 h-11 w-full rounded-lg text-sm font-medium hover:bg-primary/90"
              >
                {isSigningUp && (
                  <Loader2
                    className="size-4 animate-spin"
                    aria-hidden="true"
                  />
                )}
                Create account
              </Button>
            </motion.form>
          )}
        </AnimatePresence>

        {authConfig?.googleEnabled && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <span className="h-px flex-1 bg-border/80" />
              <span className="text-xs text-muted-foreground">or</span>
              <span className="h-px flex-1 bg-border/80" />
            </div>

            <LiquidGlass
              radius={14}
              bezel={20}
              scale={62}
              tint="subtle"
              interactive
              className="w-full"
            >
              <Button
                type="button"
                variant="ghost"
                size="lg"
                disabled={busy}
                onClick={handleGoogleSignIn}
                className="h-11 w-full gap-2.5 rounded-xl bg-transparent text-sm font-medium hover:bg-accent/40"
              >
                {isGooglePending ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <GoogleIcon />
                )}
                Continue with Google
              </Button>
            </LiquidGlass>
          </div>
        )}
      </div>
    </AuthShell>
  );
}
