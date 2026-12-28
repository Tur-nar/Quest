import { Suspense } from "react";
import type { Metadata } from "next";
import { TrashWorkspaceView } from "@/components/quests/trash-workspace-view";

export const metadata: Metadata = {
  title: "Trash · Quest",
};

export default function TrashPage() {
  return (
    <Suspense>
      <TrashWorkspaceView />
    </Suspense>
  );
}
