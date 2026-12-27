"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, XCircle } from "lucide-react";
import { useForm } from "react-hook-form";
import { AuthShell } from "@/components/common/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { AUTH_ROUTES } from "@/constants/routes";
import { useResetPassword } from "@/hooks/auth/use-auth";
import {
  resetPasswordSchema,
  type ResetPasswordValues,
} from "@/types/auth.types";

export function ResetPasswordView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const { mutate: resetPassword, isPending } = useResetPassword();

  const form = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: "", confirmPassword: "" },
  });

  const handleSubmit = (values: ResetPasswordValues) => {
    if (!token) return;
    resetPassword(
      { token, newPassword: values.newPassword },
      {
        onSuccess: () => {
          toast.add({
            title: "Password updated. Sign in with your new password.",
            type: "success",
          });
          router.replace(AUTH_ROUTES.SIGN_IN);
        },
        onError: (error: Error) => {
          toast.add({
            title: error.message || "Could not reset password.",
            type: "error",
          });
        },
      },
    );
  };

  if (!token) {
    return (
      <AuthShell side="right">
        <div className="flex flex-col items-center gap-4 text-center">
          <XCircle className="size-10 text-destructive" aria-hidden="true" />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Missing reset token
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Request a fresh password reset link to continue.
            </p>
          </div>
          <Link
            href={AUTH_ROUTES.FORGOT_PASSWORD}
            prefetch={false}
            className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Request reset link
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell side="right">
      <div className="flex flex-col gap-5 text-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Choose a new password
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Saving a new password signs out any other active sessions.
          </p>
        </div>

        <form
          onSubmit={form.handleSubmit(handleSubmit)}
          noValidate
          className="flex flex-col gap-4 text-left"
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="new-password">New password</Label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              className="h-11 bg-surface-field backdrop-blur-md"
              aria-invalid={Boolean(form.formState.errors.newPassword)}
              {...form.register("newPassword")}
            />
            {form.formState.errors.newPassword && (
              <p role="alert" className="text-xs text-destructive">
                {form.formState.errors.newPassword.message}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="confirm-password">Confirm password</Label>
            <Input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              placeholder="Repeat your new password"
              className="h-11 bg-surface-field backdrop-blur-md"
              aria-invalid={Boolean(form.formState.errors.confirmPassword)}
              {...form.register("confirmPassword")}
            />
            {form.formState.errors.confirmPassword && (
              <p role="alert" className="text-xs text-destructive">
                {form.formState.errors.confirmPassword.message}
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
            Save new password
          </Button>
        </form>
      </div>
    </AuthShell>
  );
}
