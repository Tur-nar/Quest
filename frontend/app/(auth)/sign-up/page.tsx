import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthStage } from "@/components/auth/auth-stage";

export const metadata: Metadata = {
  title: "Sign up · Quest",
};

export default function SignUpPage() {
  return (
    <Suspense>
      <AuthStage initialMode="sign-up" />
    </Suspense>
  );
}
