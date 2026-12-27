"use client";

import { useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Mail } from "lucide-react";
import { useForm } from "react-hook-form";
import { AuthShell } from "@/components/common/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { AUTH_ROUTES } from "@/constants/routes";
import { useRequestPasswordReset } from "@/hooks/auth/use-auth";
import {
  forgotPasswordSchema,
  type ForgotPasswordValues,
} from "@/types/auth.types";

export function ForgotPasswordView() {
  const [sent, setSent] = useState(false);
  const { mutate: requestReset, isPending } = useRequestPasswordReset();

  const form = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  const handleSubmit = (values: ForgotPasswordValues) => {
    requestReset(values.email, {
      onSuccess: () => {
        setSent(true);
      },
      onError: (error: Error) => {
        toast.add({
          title: error.message || "Could not send password reset email.",
          type: "error",
        });
      },
    });
  };

  return (
    <AuthShell side="left">
      <div className="flex flex-col gap-5 text-center">
        {sent ? (
          <>
            <Mail className="mx-auto size-10 text-primary" aria-hidden="true" />
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                Check your inbox
              </h1>
              <p className="mt-1.5 text-sm text-muted-foreground">
                If an account exists for that email, we sent a password reset
                link. It expires in 1 hour.
              </p>
            </div>
            <Link
              href={AUTH_ROUTES.SIGN_IN}
              prefetch={false}
              className="mt-2 inline-flex h-11 w-full items-center justify-center rounded-lg bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Back to sign in
            </Link>
          </>
        ) : (
          <>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                Reset your password
              </h1>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Enter your email and we will send a link to choose a new one.
              </p>
            </div>

            <form
              onSubmit={form.handleSubmit(handleSubmit)}
              noValidate
              className="flex flex-col gap-4 text-left"
            >
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="forgot-email">Email</Label>
                <Input
                  id="forgot-email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  className="h-11 bg-surface-field backdrop-blur-md"
                  aria-invalid={Boolean(form.formState.errors.email)}
                  {...form.register("email")}
                />
                {form.formState.errors.email && (
                  <p role="alert" className="text-xs text-destructive">
                    {form.formState.errors.email.message}
                  </p>
                )}
              </div>

              <Button
                type="submit"
                size="lg"
                disabled={isPending}
                className="h-11 w-full rounded-lg text-sm font-medium"
              >
                {isPending && (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                )}
                Send reset link
              </Button>
            </form>

            <Link
              href={AUTH_ROUTES.SIGN_IN}
              prefetch={false}
              className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Back to sign in
            </Link>
          </>
        )}
      </div>
    </AuthShell>
  );
}
