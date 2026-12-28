"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircleIcon,
  CompassIcon,
  CornerLeftUpIcon,
  GripVerticalIcon,
  PlusIcon,
  RefreshCwIcon,
  TagIcon,
} from "lucide-react";
import { cn } from "cn";
import { LiquidCard } from "@/components/common/liquid-card";
import { ManageCategoriesDialog } from "@/components/quests/manage-categories-dialog";
import { QuestCreateDialog } from "@/components/quests/quest-create-dialog";
import { QuestDetailSheet } from "@/components/quests/quest-detail-sheet";
import { QuestMoveDialog } from "@/components/quests/quest-move-dialog";
import { QuestTreeRow } from "@/components/quests/quest-tree-row";
import { QuestsFilterBar } from "@/components/quests/quests-filter-bar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { useCategories } from "@/hooks/categories/use-categories";
import { useMe } from "@/hooks/me/use-me";
import {
  useDeleteQuest,
  useMoveQuest,
  useQuests,
  useRestoreQuest,
  useUpdateQuest,
} from "@/hooks/quests/use-quests";
import {
  buildQuestTree,
  computeDropTargetSortOrder,
  filterQuestTree,
  getDescendantIds,
  hasActiveFilters,
  readExpandedIds,
  writeExpandedIds,
} from "@/lib/quest-tree";
import {
  DEFAULT_QUEST_FILTERS,
  type CategoryDto,
  type QuestDto,
  type QuestFilters,
  type QuestStatus,
} from "@/types/quest.types";

const ROOT_DROP_ID = "drop:root";

function RootDropZone({ active, over }: { active: boolean; over: boolean }) {
  const { setNodeRef } = useDroppable({
    id: ROOT_DROP_ID,
    data: { targetId: null, slot: "root" as const },
  });

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          ref={setNodeRef}
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className="overflow-hidden"
        >
          <div
            className={cn(
              "mb-3 flex items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-3 text-xs font-medium transition-colors",
              over
                ? "border-primary bg-primary/12 text-primary shadow-sm"
                : "border-border/70 bg-surface-field/60 text-muted-foreground",
            )}
          >
            <CornerLeftUpIcon className="size-3.5" aria-hidden="true" />
            Drop here to promote to top level
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function QuestsWorkspaceView() {
  const { data: me } = useMe();
  const userId = me?.user.id ?? null;

  const {
    data: quests = [],
    isPending: isQuestsLoading,
    isError: isQuestsError,
    error: questsError,
    refetch: refetchQuests,
  } = useQuests();

  const { data: categories = [] } = useCategories();

  const { mutate: updateQuest } = useUpdateQuest();
  const { mutate: moveQuest } = useMoveQuest();
  const { mutate: deleteQuest } = useDeleteQuest();
  const { mutate: restoreQuest } = useRestoreQuest();

  const [filters, setFilters] = useState<QuestFilters>(DEFAULT_QUEST_FILTERS);
  const [persistedExpanded, setPersistedExpanded] = useState<Set<string>>(
    () => new Set(),
  );
  const hasHydratedExpanded = useRef(false);

  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [createParentId, setCreateParentId] = useState<string | null>(null);
  const [selectedQuestId, setSelectedQuestId] = useState<string | null>(null);
  const [movingQuestId, setMovingQuestId] = useState<string | null>(null);
  const [categoriesOpen, setCategoriesOpen] = useState(false);

  const [draggedQuest, setDraggedQuest] = useState<QuestDto | null>(null);
  const [activeOverId, setActiveOverId] = useState<string | null>(null);

  const treeRoots = useMemo(() => buildQuestTree(quests), [quests]);
  const rootIds = useMemo(() => treeRoots.map((n) => n.quest.id), [treeRoots]);

  // Hydrate persisted expansion state once per user once quests are loaded
  useEffect(() => {
    if (!userId || isQuestsLoading || hasHydratedExpanded.current) {
      return;
    }
    hasHydratedExpanded.current = true;
    setPersistedExpanded(readExpandedIds(userId, rootIds));
  }, [userId, isQuestsLoading, rootIds]);

  const categoriesById = useMemo(() => {
    const map = new Map<string, CategoryDto>();
    for (const category of categories) {
      map.set(category.id, category);
    }
    return map;
  }, [categories]);

  const filteredResult = useMemo(
    () => filterQuestTree(treeRoots, filters),
    [treeRoots, filters],
  );

  const filtersActive = hasActiveFilters(filters);

  const effectiveExpandedIds = useMemo(() => {
    if (!filtersActive) {
      return persistedExpanded;
    }
    const merged = new Set(persistedExpanded);
    for (const id of filteredResult.tempExpandedIds) {
      merged.add(id);
    }
    return merged;
  }, [filtersActive, persistedExpanded, filteredResult.tempExpandedIds]);

  const persistExpansion = useCallback(
    (next: Set<string>) => {
      setPersistedExpanded(next);
      if (userId) {
        writeExpandedIds(userId, next);
      }
    },
    [userId],
  );

  const handleToggleExpand = useCallback(
    (id: string) => {
      const next = new Set(persistedExpanded);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      persistExpansion(next);
    },
    [persistedExpanded, persistExpansion],
  );

  const invalidDropTargetIds = useMemo(() => {
    if (!draggedQuest) {
      return new Set<string>();
    }
    const blocked = getDescendantIds(quests, draggedQuest.id);
    blocked.add(draggedQuest.id);
    return blocked;
  }, [draggedQuest, quests]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 5 },
    }),
    useSensor(KeyboardSensor),
  );

  const handleDragStart = (event: DragStartEvent) => {
    const quest = event.active.data.current?.quest as QuestDto | undefined;
    if (quest) {
      setDraggedQuest(quest);
    }
  };

  const handleDragOver = (event: DragOverEvent) => {
    setActiveOverId(event.over ? String(event.over.id) : null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const over = event.over;
    const activeQuest = event.active.data.current?.quest as
      | QuestDto
      | undefined;

    setDraggedQuest(null);
    setActiveOverId(null);

    if (!over || !activeQuest) {
      return;
    }

    const overData = over.data.current as
      | { targetId: string | null; slot: "before" | "inside" | "after" | "root" }
      | undefined;

    if (!overData) {
      return;
    }

    let nextParentId: string | null = null;
    let nextSortOrder = 0;

    if (overData.slot === "root") {
      const rootCount = quests.filter(
        (q) => q.parentId === null && q.id !== activeQuest.id,
      ).length;
      nextParentId = null;
      nextSortOrder = rootCount;
    } else if (overData.targetId) {
      if (invalidDropTargetIds.has(overData.targetId)) {
        toast.add({
          title: "A quest cannot be moved inside itself or its steps.",
          type: "warning",
        });
        return;
      }
      const computed = computeDropTargetSortOrder(
        quests,
        activeQuest.id,
        overData.targetId,
        overData.slot,
      );
      if (!computed) {
        return;
      }
      nextParentId = computed.parentId;
      nextSortOrder = computed.sortOrder;
    } else {
      return;
    }

    if (overData.slot === "inside" && overData.targetId) {
      const next = new Set(persistedExpanded);
      next.add(overData.targetId);
      persistExpansion(next);
    }

    moveQuest(
      {
        id: activeQuest.id,
        payload: { parentId: nextParentId, sortOrder: nextSortOrder },
      },
      {
        onError: (error: Error) => {
          toast.add({
            title: error.message || "Could not reorder quest.",
            type: "error",
          });
        },
      },
    );
  };

  const handleStartAddQuest = () => {
    setCreateParentId(null);
    setCreateDialogOpen(true);
  };

  const handleStartAddStep = (parentId: string) => {
    setCreateParentId(parentId);
    setCreateDialogOpen(true);
  };

  const handleToggleStatus = (quest: QuestDto) => {
    const nextStatus: QuestStatus = quest.status === "DONE" ? "ACTIVE" : "DONE";
    updateQuest(
      { id: quest.id, payload: { status: nextStatus } },
      {
        onError: (error: Error) => {
          toast.add({
            title: error.message || "Could not update status.",
            type: "error",
          });
        },
      },
    );
  };

  const handleSetStatus = (quest: QuestDto, status: QuestStatus) => {
    if (quest.status === status) {
      return;
    }
    updateQuest(
      { id: quest.id, payload: { status } },
      {
        onError: (error: Error) => {
          toast.add({
            title: error.message || "Could not update status.",
            type: "error",
          });
        },
      },
    );
  };

  const handleRestoreById = (id: string) => {
    restoreQuest(id, {
      onSuccess: (result) => {
        toast.add({
          title: result.promotedToRoot
            ? "Restored to top level"
            : "Quest restored",
          type: "success",
        });
      },
      onError: (error: Error) => {
        toast.add({
          title: error.message || "Could not restore quest.",
          type: "error",
        });
      },
    });
  };

  const handleDelete = (quest: QuestDto) => {
    deleteQuest(quest.id, {
      onSuccess: (result) => {
        toast.add({
          title:
            result.deletedCount > 1
              ? `Moved "${quest.title}" and ${result.deletedCount - 1} ${result.deletedCount - 1 === 1 ? "step" : "steps"} to Trash`
              : `Moved "${quest.title}" to Trash`,
          type: "info",
          timeout: 6000,
          actionProps: {
            children: "Undo",
            onClick: () => handleRestoreById(quest.id),
          },
        });
      },
      onError: (error: Error) => {
        toast.add({
          title: error.message || "Could not delete quest.",
          type: "error",
        });
      },
    });
  };

  const createParentQuest = useMemo(
    () =>
      createParentId
        ? (quests.find((item) => item.id === createParentId) ?? null)
        : null,
    [quests, createParentId],
  );

  const selectedQuest = useMemo(
    () => quests.find((item) => item.id === selectedQuestId) ?? null,
    [quests, selectedQuestId],
  );

  const movingQuest = useMemo(
    () => quests.find((item) => item.id === movingQuestId) ?? null,
    [quests, movingQuestId],
  );

  const totalCount = quests.length;
  const doneCount = quests.filter((q) => q.status === "DONE").length;
  const activeCount = quests.filter((q) => q.status === "ACTIVE").length;

  return (
    <div className="flex flex-col gap-5">
      {/* Page Header */}
      <motion.header
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
      >
        <div className="min-w-0">
          <h1 className="font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Quests
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {totalCount === 0
              ? "Map your goals into clear steps and track every move."
              : `${activeCount} active, ${doneCount} done across ${rootIds.length} top level ${rootIds.length === 1 ? "quest" : "quests"}.`}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setCategoriesOpen(true)}
            className="h-9 gap-1.5 rounded-full border-border/70 bg-surface-field/80 px-4 backdrop-blur-md"
          >
            <TagIcon className="size-3.5" aria-hidden="true" />
            Manage Categories
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleStartAddQuest}
            className="h-9 gap-1.5 rounded-full px-4 shadow-sm"
          >
            <PlusIcon className="size-4" aria-hidden="true" />
            New Quest
          </Button>
        </div>
      </motion.header>

      {/* Filter Bar */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
      >
        <QuestsFilterBar
          filters={filters}
          categories={categories}
          onChange={setFilters}
        />
      </motion.div>

      {/* Main Tree Workspace */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.36, delay: 0.09, ease: [0.22, 1, 0.36, 1] }}
      >
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={() => {
            setDraggedQuest(null);
            setActiveOverId(null);
          }}
        >
          <RootDropZone
            active={Boolean(draggedQuest && draggedQuest.parentId !== null)}
            over={activeOverId === ROOT_DROP_ID}
          />

          <LiquidCard className="overflow-hidden border-border/55">
            {isQuestsLoading ? (
              <div
                aria-busy="true"
                aria-label="Loading quests"
                className="flex flex-col divide-y divide-border/40"
              >
                {Array.from({ length: 5 }).map((_, index) => (
                  <div
                    key={index}
                    className="flex items-center gap-3 px-4 py-3.5"
                    style={{
                      paddingLeft: index === 1 || index === 2 ? 48 : 16,
                    }}
                  >
                    <Skeleton className="size-5 rounded-full" />
                    <Skeleton className="h-4 flex-1 max-w-64 rounded-full" />
                    <Skeleton className="h-5 w-14 rounded-full" />
                  </div>
                ))}
              </div>
            ) : isQuestsError ? (
              <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
                <span className="flex size-11 items-center justify-center rounded-full bg-destructive/12 text-destructive">
                  <AlertCircleIcon className="size-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-medium text-foreground">
                    Could not load your Quests
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {questsError instanceof Error
                      ? questsError.message
                      : "Please try again."}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => refetchQuests()}
                  className="gap-1.5 rounded-full"
                >
                  <RefreshCwIcon className="size-3.5" aria-hidden="true" />
                  Retry
                </Button>
              </div>
            ) : quests.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-4 px-6 py-16 text-center">
                <motion.span
                  initial={{ scale: 0.85, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 320, damping: 24 }}
                  className="flex size-14 items-center justify-center rounded-xl border border-border/60 bg-primary/10 text-primary shadow-sm"
                >
                  <CompassIcon className="size-6" aria-hidden="true" />
                </motion.span>
                <div className="max-w-sm">
                  <h2 className="font-heading text-lg font-semibold text-foreground">
                    Start your first Quest
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Break a big goal into nested steps, group it by category,
                    and reorder as your plans evolve.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleStartAddQuest}
                  className="gap-1.5 rounded-full px-5"
                >
                  <PlusIcon className="size-4" aria-hidden="true" />
                  Create your first Quest
                </Button>
              </div>
            ) : filteredResult.nodes.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
                <p className="text-sm font-medium text-foreground">
                  No matching Quests
                </p>
                <p className="text-xs text-muted-foreground">
                  Try widening your search or clearing active filters.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setFilters(DEFAULT_QUEST_FILTERS)}
                  className="rounded-full"
                >
                  Clear filters
                </Button>
              </div>
            ) : (
              <ul>
                <AnimatePresence initial={false}>
                  {filteredResult.nodes.map((node) => (
                    <QuestTreeRow
                      key={node.quest.id}
                      node={node}
                      categoriesById={categoriesById}
                      expandedIds={effectiveExpandedIds}
                      isDraggingAny={Boolean(draggedQuest)}
                      draggedId={draggedQuest?.id ?? null}
                      invalidDropTargetIds={invalidDropTargetIds}
                      activeOverId={activeOverId}
                      onToggleExpand={handleToggleExpand}
                      onToggleStatus={handleToggleStatus}
                      onSetStatus={handleSetStatus}
                      onSelect={(quest) => setSelectedQuestId(quest.id)}
                      onStartAddStep={handleStartAddStep}
                      onMove={(quest) => setMovingQuestId(quest.id)}
                      onDelete={handleDelete}
                    />
                  ))}
                </AnimatePresence>
              </ul>
            )}
          </LiquidCard>

          {/* Elevated liquid glass drag overlay */}
          <DragOverlay dropAnimation={{ duration: 220, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }}>
            {draggedQuest ? (
              <div className="flex max-w-sm items-center gap-2 rounded-xl border border-primary/40 bg-popover/90 px-3.5 py-2.5 shadow-xl backdrop-blur-xl">
                <GripVerticalIcon
                  className="size-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span className="truncate text-sm font-medium text-foreground">
                  {draggedQuest.title}
                </span>
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </motion.div>

      {/* Liquid Glass Create Quest / Step Modal */}
      <QuestCreateDialog
        open={createDialogOpen}
        onOpenChange={(open) => {
          setCreateDialogOpen(open);
          if (!open) setCreateParentId(null);
        }}
        categories={categories}
        parentQuest={createParentQuest}
        onCreated={(created) => {
          if (created.parentId) {
            const next = new Set(persistedExpanded);
            next.add(created.parentId);
            persistExpansion(next);
          }
        }}
      />

      {/* Detail Side Sheet */}
      <QuestDetailSheet
        quest={selectedQuest}
        categories={categories}
        open={Boolean(selectedQuest)}
        onOpenChange={(open) => {
          if (!open) setSelectedQuestId(null);
        }}
        onAddStep={handleStartAddStep}
        onMove={(quest) => setMovingQuestId(quest.id)}
        onDelete={handleDelete}
      />

      {/* Accessible Move / Reparent Dialog */}
      <QuestMoveDialog
        quest={movingQuest}
        allQuests={quests}
        treeRoots={treeRoots}
        open={Boolean(movingQuest)}
        onOpenChange={(open) => {
          if (!open) setMovingQuestId(null);
        }}
        onMoved={(parentId) => {
          if (parentId) {
            const next = new Set(persistedExpanded);
            next.add(parentId);
            persistExpansion(next);
          }
        }}
      />

      {/* Manage Categories Dialog */}
      <ManageCategoriesDialog
        open={categoriesOpen}
        onOpenChange={setCategoriesOpen}
        categories={categories}
      />
    </div>
  );
}
