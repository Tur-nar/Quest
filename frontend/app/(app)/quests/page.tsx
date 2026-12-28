import { Suspense } from "react";
import type { Metadata } from "next";
import { QuestsWorkspaceView } from "@/components/quests/quests-workspace-view";

export const metadata: Metadata = {
  title: "Quests · Quest",
};

export default function QuestsPage() {
  return (
    <Suspense>
      <QuestsWorkspaceView />
    </Suspense>
  );
}
