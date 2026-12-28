"use client";

import { useMemo, useState } from "react";
import { ArrowRightLeftIcon, Loader2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { useMoveQuest } from "@/hooks/quests/use-quests";
import {
  compareQuests,
  flattenTreeForSelect,
  getDescendantIds,
} from "@/lib/quest-tree";
import type { QuestDto, QuestTreeNode } from "@/types/quest.types";

const ROOT_PARENT_VALUE = "__ROOT__";

interface QuestMoveDialogProps {
  quest: QuestDto | null;
  allQuests: QuestDto[];
  treeRoots: QuestTreeNode[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onMoved?: (parentId: string | null) => void;
}

export function QuestMoveDialog({
  quest,
  allQuests,
  treeRoots,
  open,
  onOpenChange,
  onMoved,
}: QuestMoveDialogProps) {
  const { mutate: moveQuest, isPending } = useMoveQuest();
  const [parentOverride, setParentOverride] = useState<{
    questId: string;
    value: string;
  } | null>(null);
  const [positionOverride, setPositionOverride] = useState<{
    questId: string;
    value: string;
  } | null>(null);

  const defaultParentValue = quest?.parentId ?? ROOT_PARENT_VALUE;
  const parentValue =
    parentOverride && quest && parentOverride.questId === quest.id
      ? parentOverride.value
      : defaultParentValue;

  const disabledIds = useMemo(() => {
    if (!quest) {
      return new Set<string>();
    }
    const descendants = getDescendantIds(allQuests, quest.id);
    descendants.add(quest.id);
    return descendants;
  }, [allQuests, quest]);

  const parentOptions = useMemo(
    () => flattenTreeForSelect(treeRoots, disabledIds),
    [treeRoots, disabledIds],
  );

  const resolvedParentId =
    parentValue === ROOT_PARENT_VALUE ? null : parentValue;

  const destinationSiblingsWithoutSelf = useMemo(() => {
    if (!quest) {
      return [];
    }
    return allQuests
      .filter((item) => item.parentId === resolvedParentId && item.id !== quest.id)
      .sort(compareQuests);
  }, [allQuests, quest, resolvedParentId]);

  const maxPosition = destinationSiblingsWithoutSelf.length + 1;

  const defaultPositionValue = useMemo(() => {
    if (!quest) {
      return "1";
    }
    const currentSiblings = allQuests
      .filter((item) => item.parentId === quest.parentId)
      .sort(compareQuests);
    const currentIndex = currentSiblings.findIndex((item) => item.id === quest.id);
    return String(currentIndex >= 0 ? currentIndex + 1 : 1);
  }, [quest, allQuests]);

  const rawPositionValue =
    positionOverride && quest && positionOverride.questId === quest.id
      ? positionOverride.value
      : defaultPositionValue;

  const parsedPosition = Number(rawPositionValue);
  const clampedPosition =
    Number.isInteger(parsedPosition) && parsedPosition >= 1
      ? Math.min(parsedPosition, maxPosition)
      : 1;
  const positionValue = String(clampedPosition);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setParentOverride(null);
      setPositionOverride(null);
    }
    onOpenChange(nextOpen);
  };

  const handleConfirm = (event: React.FormEvent) => {
    event.preventDefault();
    if (!quest) {
      return;
    }
    const sortOrder = clampedPosition - 1;

    moveQuest(
      {
        id: quest.id,
        payload: { parentId: resolvedParentId, sortOrder },
      },
      {
        onSuccess: () => {
          toast.add({ title: "Quest moved", type: "success" });
          onMoved?.(resolvedParentId);
          handleOpenChange(false);
        },
        onError: (error: Error) => {
          toast.add({
            title: error.message || "Could not move quest.",
            type: "error",
          });
        },
      },
    );
  };

  const selectedParentLabel =
    parentValue === ROOT_PARENT_VALUE
      ? "Top level (no parent)"
      : (parentOptions.find((option) => option.id === parentValue)?.title ??
        "Top level (no parent)");

  const positionOptions = Array.from(
    { length: maxPosition },
    (_, index) => index + 1,
  );

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ArrowRightLeftIcon className="size-4 text-primary" aria-hidden="true" />
            Move quest
          </DialogTitle>
          <DialogDescription>
            {quest ? (
              <>
                Choose a new location and order for{" "}
                <strong className="text-foreground">{quest.title}</strong>.
              </>
            ) : (
              "Choose a new location and order."
            )}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleConfirm} className="flex flex-col gap-4 py-1">
          <div className="flex flex-col gap-2">
            <Label htmlFor="move-parent-select">Parent location</Label>
            <Select
              value={parentValue}
              onValueChange={(value) => {
                if (typeof value === "string" && quest) {
                  setParentOverride({ questId: quest.id, value });
                  const nextParentId = value === ROOT_PARENT_VALUE ? null : value;
                  const count = allQuests.filter(
                    (item) => item.parentId === nextParentId && item.id !== quest.id,
                  ).length;
                  setPositionOverride({
                    questId: quest.id,
                    value: String(count + 1),
                  });
                }
              }}
            >
              <SelectTrigger id="move-parent-select">
                <SelectValue>{selectedParentLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent className="max-h-72">
                <SelectItem value={ROOT_PARENT_VALUE}>
                  Top level (no parent)
                </SelectItem>
                {parentOptions.map((option) => (
                  <SelectItem
                    key={option.id}
                    value={option.id}
                    disabled={option.disabled}
                  >
                    <span
                      className="flex items-center gap-1.5 truncate"
                      style={{
                        paddingLeft: `${Math.min(option.depth, 6) * 14}px`,
                      }}
                    >
                      <span className="truncate">{option.title}</span>
                      {option.disabled && (
                        <span className="text-[11px] text-muted-foreground">
                          (unavailable)
                        </span>
                      )}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="move-position-select">Position among siblings</Label>
            <Select
              value={positionValue}
              onValueChange={(value) => {
                if (typeof value === "string" && quest) {
                  setPositionOverride({ questId: quest.id, value });
                }
              }}
            >
              <SelectTrigger id="move-position-select">
                <SelectValue>
                  {positionValue === "1"
                    ? `1 (First)`
                    : positionValue === String(maxPosition)
                      ? `${maxPosition} (Last)`
                      : positionValue}
                </SelectValue>
              </SelectTrigger>
              <SelectContent className="max-h-60">
                {positionOptions.map((pos) => (
                  <SelectItem key={pos} value={String(pos)}>
                    {pos === 1 && maxPosition === 1
                      ? "1 (Only item)"
                      : pos === 1
                        ? "1 (First)"
                        : pos === maxPosition
                          ? `${pos} (Last)`
                          : String(pos)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => handleOpenChange(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isPending}
              className="gap-1.5 rounded-full px-5"
            >
              {isPending && (
                <Loader2Icon
                  className="size-3.5 animate-spin"
                  aria-hidden="true"
                />
              )}
              Move here
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
