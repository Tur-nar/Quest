import { Suspense } from "react";
import type { Metadata } from "next";
import { OnboardingView } from "@/components/auth/onboarding-view";

export const metadata: Metadata = {
  title: "Quick setup · Quest",
};

export default function OnboardingPage() {
  return (
    <Suspense>
      <OnboardingView />
    </Suspense>
  );
}
