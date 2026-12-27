import { Suspense } from "react";
import type { Metadata } from "next";
import { QuestsPlaceholderView } from "@/components/quests/quests-placeholder-view";

export const metadata: Metadata = {
  title: "Quests · Quest",
};

export default function QuestsPage() {
  return (
    <Suspense>
      <QuestsPlaceholderView />
    </Suspense>
  );
}
