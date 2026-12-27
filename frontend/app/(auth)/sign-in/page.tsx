import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthStage } from "@/components/auth/auth-stage";

export const metadata: Metadata = {
  title: "Sign in · Quest",
};

export default function SignInPage() {
  return (
    <Suspense>
      <AuthStage initialMode="sign-in" />
    </Suspense>
  );
}
