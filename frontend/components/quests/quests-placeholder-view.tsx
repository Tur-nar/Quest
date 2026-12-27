"use client";

import { Clock, Layers, Loader2, Sparkles } from "lucide-react";
import {
  LiquidCard,
  LiquidCardContent,
  LiquidCardDescription,
  LiquidCardHeader,
  LiquidCardTitle,
} from "@/components/common/liquid-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useMe } from "@/hooks/me/use-me";

export function QuestsPlaceholderView() {
  const { data: me, isPending, isError, refetch } = useMe();

  if (isPending) {
    return (
      <div
        className="flex items-center gap-3 py-12 text-sm text-muted-foreground"
        role="status"
      >
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        Loading your workspace...
      </div>
    );
  }

  if (isError) {
    return (
      <LiquidCard className="">
        <LiquidCardHeader>
          <LiquidCardTitle>Could not load your profile</LiquidCardTitle>
          <LiquidCardDescription>
            Check your connection and try again.
          </LiquidCardDescription>
        </LiquidCardHeader>
        <LiquidCardContent>
          <Button type="button" onClick={() => void refetch()}>
            Retry
          </Button>
        </LiquidCardContent>
      </LiquidCard>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-1.5">
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">
          Welcome, {me.user.name || "there"}
        </h1>
        <p className="text-sm text-muted-foreground">
          Your account, session, timezone, and starter categories are ready.
        </p>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <LiquidCard interactive>
          <LiquidCardHeader>
            <LiquidCardDescription className="flex items-center gap-1.5">
              <Clock className="size-3.5" aria-hidden="true" />
              Timezone
            </LiquidCardDescription>
            <LiquidCardTitle className="text-lg">
              {me.settings.timezone}
            </LiquidCardTitle>
          </LiquidCardHeader>
        </LiquidCard>

        <LiquidCard interactive>
          <LiquidCardHeader>
            <LiquidCardDescription className="flex items-center gap-1.5">
              <Layers className="size-3.5" aria-hidden="true" />
              Categories
            </LiquidCardDescription>
            <LiquidCardTitle className="text-lg">
              {me.categories.length}
            </LiquidCardTitle>
          </LiquidCardHeader>
        </LiquidCard>

        <LiquidCard interactive>
          <LiquidCardHeader>
            <LiquidCardDescription className="flex items-center gap-1.5">
              <Sparkles className="size-3.5" aria-hidden="true" />
              AI suggestions
            </LiquidCardDescription>
            <LiquidCardTitle className="text-lg">
              {me.settings.aiEnabled ? "Enabled" : "Off"}
            </LiquidCardTitle>
          </LiquidCardHeader>
        </LiquidCard>
      </section>

      <LiquidCard>
        <LiquidCardHeader>
          <LiquidCardTitle>Your categories</LiquidCardTitle>
          <LiquidCardDescription>
            Created during quick setup. You will attach Quests to these next.
          </LiquidCardDescription>
        </LiquidCardHeader>
        <LiquidCardContent>
          {me.categories.length === 0 ? (
            <p className="text-sm text-muted-foreground">No categories yet.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {me.categories.map((category) => (
                <Badge
                  key={category.id}
                  variant="outline"
                  className="h-8 gap-2 bg-surface-field px-3.5 text-sm font-medium backdrop-blur-md"
                >
                  <span
                    aria-hidden="true"
                    className="size-2.5 rounded-full"
                    style={{ backgroundColor: category.color }}
                  />
                  {category.name}
                </Badge>
              ))}
            </div>
          )}
        </LiquidCardContent>
      </LiquidCard>

      <LiquidCard>
        <LiquidCardHeader>
          <LiquidCardTitle>Next up in Phase 1</LiquidCardTitle>
          <LiquidCardDescription>
            Quest CRUD, unlimited nested steps, move validation, soft delete
            with restore, and the tree view land in the next slice.
          </LiquidCardDescription>
        </LiquidCardHeader>
      </LiquidCard>
    </div>
  );
}
