"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Plus } from "lucide-react";
import { SessionGuard } from "@/components/auth/session-guard";
import { AuthShell } from "@/components/common/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { APP_ROUTES } from "@/constants/routes";
import { useCompleteOnboarding, useMe } from "@/hooks/me/use-me";
import type { StarterCategory } from "@/types/me.types";

const FALLBACK_TIMEZONE = "Africa/Lagos";

interface SelectableCategory extends StarterCategory {
  selected: boolean;
}

function getBrowserTimezone(): string {
  if (typeof window === "undefined") return FALLBACK_TIMEZONE;
  try {
    return (
      Intl.DateTimeFormat().resolvedOptions().timeZone || FALLBACK_TIMEZONE
    );
  } catch {
    return FALLBACK_TIMEZONE;
  }
}

function getTimezoneOptions(): string[] {
  try {
    const supported = Intl.supportedValuesOf("timeZone");
    return Array.from(new Set([FALLBACK_TIMEZONE, "UTC", ...supported])).sort();
  } catch {
    return [FALLBACK_TIMEZONE, "UTC"];
  }
}

function OnboardingForm() {
  const router = useRouter();
  const { data: me, isPending, isError, refetch } = useMe();
  const { mutate: completeOnboarding, isPending: isSubmitting } =
    useCompleteOnboarding();

  const timezoneOptions = useMemo(() => getTimezoneOptions(), []);
  const [timezone, setTimezone] = useState<string>(getBrowserTimezone);
  const [customName, setCustomName] = useState("");
  const [items, setItems] = useState<SelectableCategory[] | null>(null);

  const resolvedItems: SelectableCategory[] =
    items ??
    (me?.starterCategories ?? []).map((cat) => ({
      name: cat.name,
      color: cat.color,
      selected: true,
    }));

  const handleToggle = (name: string) => {
    setItems(
      resolvedItems.map((item) =>
        item.name.toLowerCase() === name.toLowerCase()
          ? { ...item, selected: !item.selected }
          : item,
      ),
    );
  };

  const handleAddCustom = () => {
    const trimmed = customName.trim();
    if (!trimmed) return;
    if (trimmed.length > 40) {
      toast.add({
        title: "Category names must be 40 characters or fewer.",
        type: "error",
      });
      return;
    }
    const exists = resolvedItems.some(
      (item) => item.name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (exists) {
      setItems(
        resolvedItems.map((item) =>
          item.name.toLowerCase() === trimmed.toLowerCase()
            ? { ...item, selected: true }
            : item,
        ),
      );
      setCustomName("");
      return;
    }
    if (resolvedItems.length >= 30) {
      toast.add({
        title: "You can add up to 30 categories during setup.",
        type: "error",
      });
      return;
    }

    const palette = me?.starterCategories ?? [];
    const color =
      palette.length > 0
        ? palette[resolvedItems.length % palette.length].color
        : "#0EA5E9";

    setItems([...resolvedItems, { name: trimmed, color, selected: true }]);
    setCustomName("");
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const selected = resolvedItems
      .filter((item) => item.selected)
      .map(({ name, color }) => ({ name, color }));

    if (selected.length === 0) {
      toast.add({
        title: "Keep at least one category to finish setup.",
        type: "error",
      });
      return;
    }

    completeOnboarding(
      { timezone, categories: selected },
      {
        onSuccess: () => {
          toast.add({ title: "Your space is ready.", type: "success" });
          router.replace(APP_ROUTES.QUESTS);
        },
        onError: (error: Error) => {
          toast.add({
            title: error.message || "Could not finish setup.",
            type: "error",
          });
        },
      },
    );
  };

  if (isPending) {
    return (
      <div
        className="flex flex-col items-center gap-3 py-12 text-center"
        role="status"
      >
        <Loader2
          className="size-6 animate-spin text-primary"
          aria-hidden="true"
        />
        <p className="text-sm text-muted-foreground">Loading your setup...</p>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Could not load setup
        </h1>
        <p className="text-sm text-muted-foreground">
          Check your connection and try again.
        </p>
        <Button type="button" onClick={() => void refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <div className="text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Quick setup
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Confirm your timezone and pick starter categories. You can edit these
          anytime.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="onboarding-timezone">Timezone</Label>
        <select
          id="onboarding-timezone"
          value={timezone}
          onChange={(e) => setTimezone(e.target.value)}
          className="h-11 w-full rounded-lg border border-input bg-surface-field px-3 text-sm text-foreground backdrop-blur-md outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {timezoneOptions.map((tz) => (
            <option key={tz} value={tz} className="bg-popover text-popover-foreground">
              {tz}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-2.5">
        <Label>Categories</Label>
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Starter categories"
        >
          {resolvedItems.map((item) => (
            <button
              key={item.name}
              type="button"
              aria-pressed={item.selected}
              onClick={() => handleToggle(item.name)}
              className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors backdrop-blur-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                item.selected
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-surface-field text-muted-foreground hover:text-foreground"
              }`}
            >
              <span
                aria-hidden="true"
                className="size-2.5 rounded-full"
                style={{
                  backgroundColor: item.selected ? "currentColor" : item.color,
                }}
              />
              {item.name}
              {item.selected && <Check className="size-3.5" aria-hidden="true" />}
            </button>
          ))}
        </div>

        <div className="mt-1 flex gap-2">
          <Input
            type="text"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddCustom();
              }
            }}
            placeholder="Add a custom category"
            aria-label="Custom category name"
            className="h-11 bg-surface-field backdrop-blur-md"
          />
          <Button
            type="button"
            variant="outline"
            onClick={handleAddCustom}
            aria-label="Add category"
            className="h-11 shrink-0 bg-surface-field px-3.5 backdrop-blur-md"
          >
            <Plus className="size-4" aria-hidden="true" />
            Add
          </Button>
        </div>
      </div>

      <Button
        type="submit"
        size="lg"
        disabled={isSubmitting}
        className="h-11 w-full rounded-lg text-sm font-medium"
      >
        {isSubmitting && (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        )}
        Finish setup
      </Button>
    </form>
  );
}

export function OnboardingView() {
  return (
    <SessionGuard mode="onboarding">
      <AuthShell side="center">
        <OnboardingForm />
      </AuthShell>
    </SessionGuard>
  );
}
