"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { formatDistanceToNow } from "date-fns";
import {
  AlertCircleIcon,
  ArrowLeftIcon,
  Loader2Icon,
  RefreshCwIcon,
  RotateCcwIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from "lucide-react";
import { LiquidCard } from "@/components/common/liquid-card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { APP_ROUTES } from "@/constants/routes";
import { useMe } from "@/hooks/me/use-me";
import {
  usePermanentDeleteQuest,
  useRestoreQuest,
  useTrash,
} from "@/hooks/quests/use-quests";
import type { TrashBatchDto } from "@/types/quest.types";

export function TrashWorkspaceView() {
  const { data: me } = useMe();
  const {
    data: items = [],
    isPending: isLoading,
    isError,
    error,
    refetch,
  } = useTrash(Boolean(me?.user.id));

  const { mutate: restoreQuest } = useRestoreQuest();
  const { mutate: permanentDeleteQuest } = usePermanentDeleteQuest();

  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<TrashBatchDto | null>(
    null,
  );

  const handleRestore = (item: TrashBatchDto) => {
    setRestoringId(item.id);
    restoreQuest(item.id, {
      onSuccess: (result) => {
        setRestoringId(null);
        toast.add({
          title: result.promotedToRoot
            ? "Restored to top level"
            : "Quest restored",
          type: "success",
        });
      },
      onError: (err: Error) => {
        setRestoringId(null);
        toast.add({
          title: err.message || "Could not restore quest.",
          type: "error",
        });
      },
    });
  };

  const handlePermanentDelete = (item: TrashBatchDto) => {
    setDeletingId(item.id);
    permanentDeleteQuest(item.id, {
      onSuccess: () => {
        setDeletingId(null);
        toast.add({ title: "Deleted forever", type: "success" });
      },
      onError: (err: Error) => {
        setDeletingId(null);
        toast.add({
          title: err.message || "Could not delete permanently.",
          type: "error",
        });
      },
    });
  };

  const separateCascadeCount = pendingDelete
    ? Math.max(
        0,
        pendingDelete.totalCascadeCount - pendingDelete.descendantCount,
      )
    : 0;

  return (
    <div className="flex flex-col gap-5">
      <motion.header
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h1 className="font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              Trash
            </h1>
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={items.length}
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.8, opacity: 0 }}
                transition={{ duration: 0.16 }}
              >
                <Badge
                  variant="secondary"
                  className="rounded-full px-2.5 py-0.5 text-xs tabular-nums"
                >
                  {items.length}
                </Badge>
              </motion.span>
            </AnimatePresence>
          </div>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Deleted Quests stay here until you restore them or remove them
            forever.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          render={<Link href={APP_ROUTES.QUESTS} prefetch={false} />}
          className="h-9 shrink-0 gap-1.5 rounded-full border-border/70 bg-surface-field/80 px-4 backdrop-blur-md"
        >
          <ArrowLeftIcon className="size-3.5" aria-hidden="true" />
          Back to Quests
        </Button>
      </motion.header>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.36, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
      >
        <LiquidCard className="overflow-hidden border-border/55">
          {isLoading ? (
            <div
              aria-busy="true"
              aria-label="Loading Trash"
              className="flex flex-col divide-y divide-border/40"
            >
              {Array.from({ length: 4 }).map((_, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between gap-4 px-5 py-4"
                >
                  <div className="flex flex-1 flex-col gap-2">
                    <Skeleton className="h-4 w-56 rounded-full" />
                    <Skeleton className="h-3 w-32 rounded-full" />
                  </div>
                  <Skeleton className="h-8 w-24 rounded-full" />
                </div>
              ))}
            </div>
          ) : isError ? (
            <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
              <span className="flex size-11 items-center justify-center rounded-full bg-destructive/12 text-destructive">
                <AlertCircleIcon className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-medium text-foreground">
                  Could not load Trash
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {error instanceof Error
                    ? error.message
                    : "Please try again."}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => refetch()}
                className="gap-1.5 rounded-full"
              >
                <RefreshCwIcon className="size-3.5" aria-hidden="true" />
                Retry
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-4 px-6 py-16 text-center">
              <motion.span
                initial={{ scale: 0.85, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 320, damping: 24 }}
                className="flex size-14 items-center justify-center rounded-xl border border-border/60 bg-muted/60 text-muted-foreground shadow-sm"
              >
                <Trash2Icon className="size-6" aria-hidden="true" />
              </motion.span>
              <div className="max-w-sm">
                <h2 className="font-heading text-lg font-semibold text-foreground">
                  Trash is empty
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  When you delete a Quest or Step, it lands here so you can
                  restore it anytime or clear it for good.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                render={<Link href={APP_ROUTES.QUESTS} prefetch={false} />}
                className="gap-1.5 rounded-full px-5"
              >
                <ArrowLeftIcon className="size-3.5" aria-hidden="true" />
                Go to Quests
              </Button>
            </div>
          ) : (
            <ul className="divide-y divide-border/45">
              <AnimatePresence initial={false}>
                {items.map((item) => {
                  const extraOlder = Math.max(
                    0,
                    item.totalCascadeCount - item.descendantCount,
                  );
                  const isRestoring = restoringId === item.id;
                  const isDeleting = deletingId === item.id;
                  const timeLabel = formatDistanceToNow(
                    new Date(item.deletedAt),
                    { addSuffix: true },
                  );

                  return (
                    <motion.li
                      key={item.id}
                      layout
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -16, height: 0 }}
                      transition={{
                        duration: 0.22,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="flex flex-col gap-3 px-4 py-4 transition-colors hover:bg-foreground/[0.02] sm:flex-row sm:items-center sm:justify-between sm:px-5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground sm:text-[15px]">
                          {item.title}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span>Deleted {timeLabel}</span>
                          {item.descendantCount > 0 && (
                            <Badge
                              variant="outline"
                              className="rounded-full px-2 py-0 text-[11px]"
                            >
                              +{item.descendantCount}{" "}
                              {item.descendantCount === 1 ? "step" : "steps"}
                            </Badge>
                          )}
                          {extraOlder > 0 && (
                            <Badge
                              variant="outline"
                              className="rounded-full border-amber-500/40 px-2 py-0 text-[11px] text-amber-700 dark:text-amber-300"
                            >
                              {extraOlder} earlier trashed{" "}
                              {extraOlder === 1 ? "child" : "children"}
                            </Badge>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isRestoring || isDeleting}
                          onClick={() => handleRestore(item)}
                          className="h-8 gap-1.5 rounded-full bg-surface-field/70"
                        >
                          {isRestoring ? (
                            <Loader2Icon
                              className="size-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <RotateCcwIcon
                              className="size-3.5"
                              aria-hidden="true"
                            />
                          )}
                          Restore
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isRestoring || isDeleting}
                          onClick={() => setPendingDelete(item)}
                          className="h-8 gap-1.5 rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive"
                        >
                          {isDeleting ? (
                            <Loader2Icon
                              className="size-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <Trash2Icon
                              className="size-3.5"
                              aria-hidden="true"
                            />
                          )}
                          Delete forever
                        </Button>
                      </div>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          )}
        </LiquidCard>
      </motion.div>

      <AlertDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setPendingDelete(null);
        }}
      >
        <AlertDialogContent variant="liquid">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete forever?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete ? (
                <>
                  <strong>{pendingDelete.title}</strong>
                  {pendingDelete.descendantCount > 0
                    ? ` and its ${pendingDelete.descendantCount} nested ${pendingDelete.descendantCount === 1 ? "step" : "steps"}`
                    : ""}{" "}
                  will be permanently removed. This cannot be undone.
                </>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {separateCascadeCount > 0 && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200"
            >
              <TriangleAlertIcon
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <span>
                This also destroys {separateCascadeCount} separately trashed
                child {separateCascadeCount === 1 ? "batch" : "batches"} nested
                inside this Quest.
              </span>
            </div>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (pendingDelete) {
                  handlePermanentDelete(pendingDelete);
                  setPendingDelete(null);
                }
              }}
            >
              Delete forever
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
