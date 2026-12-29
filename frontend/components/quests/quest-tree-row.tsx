"use client";

import { useDraggable, useDroppable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRightLeftIcon,
  ChevronRightIcon,
  GripVerticalIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  RepeatIcon,
  SproutIcon,
  Trash2Icon,
  ZapIcon,
} from "lucide-react";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { QuestStatusToggle } from "@/components/quests/quest-status-toggle";
import {
  MAX_VISUAL_TREE_DEPTH,
  type CategoryDto,
  type QuestDto,
  type QuestStatus,
  type QuestTreeNode,
  type QuestType,
} from "@/types/quest.types";

interface QuestTreeRowProps {
  node: QuestTreeNode;
  categoriesById: Map<string, CategoryDto>;
  expandedIds: Set<string>;
  isDraggingAny: boolean;
  draggedId: string | null;
  invalidDropTargetIds: Set<string>;
  activeOverId: string | null;
  onToggleExpand: (id: string) => void;
  onToggleStatus: (quest: QuestDto) => void;
  onSetStatus: (quest: QuestDto, status: QuestStatus) => void;
  onSelect: (quest: QuestDto) => void;
  onStartAddStep: (parentId: string) => void;
  onMove: (quest: QuestDto) => void;
  onDelete: (quest: QuestDto) => void;
}

const TYPE_META: Record<
  QuestType,
  { label: string; icon: typeof ZapIcon; className: string }
> = {
  ONCE: {
    label: "Once",
    icon: ZapIcon,
    className: "border-border/60 bg-background/50 text-muted-foreground",
  },
  GROWTH: {
    label: "Growth",
    icon: SproutIcon,
    className:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  REPEAT: {
    label: "Repeat",
    icon: RepeatIcon,
    className:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  },
};

export function QuestTreeRow({
  node,
  categoriesById,
  expandedIds,
  isDraggingAny,
  draggedId,
  invalidDropTargetIds,
  activeOverId,
  onToggleExpand,
  onToggleStatus,
  onSetStatus,
  onSelect,
  onStartAddStep,
  onMove,
  onDelete,
}: QuestTreeRowProps) {
  const { quest, depth, children, directStepsTotal, directStepsDone } = node;
  const hasChildren = children.length > 0;
  const isExpanded = expandedIds.has(quest.id);
  const category = quest.categoryId
    ? categoriesById.get(quest.categoryId)
    : undefined;
  const typeMeta = TYPE_META[quest.type];
  const TypeIcon = typeMeta.icon;

  const visualDepth = Math.min(depth, MAX_VISUAL_TREE_DEPTH);
  const isBeyondCap = depth > MAX_VISUAL_TREE_DEPTH;
  const indentPx = visualDepth * 24;

  const isSelfDragged = draggedId === quest.id;
  const isInvalidDropTarget = invalidDropTargetIds.has(quest.id);

  const {
    attributes,
    listeners,
    setNodeRef: setDragRef,
    transform,
    isDragging,
  } = useDraggable({
    id: quest.id,
    data: { quest },
  });

  const beforeId = `drop:${quest.id}:before`;
  const insideId = `drop:${quest.id}:inside`;
  const afterId = `drop:${quest.id}:after`;

  const { setNodeRef: setBeforeRef } = useDroppable({
    id: beforeId,
    disabled: isInvalidDropTarget,
    data: { targetId: quest.id, slot: "before" as const },
  });

  const { setNodeRef: setInsideRef } = useDroppable({
    id: insideId,
    disabled: isInvalidDropTarget,
    data: { targetId: quest.id, slot: "inside" as const },
  });

  const { setNodeRef: setAfterRef } = useDroppable({
    id: afterId,
    disabled: isInvalidDropTarget,
    data: { targetId: quest.id, slot: "after" as const },
  });

  const isOverBefore = activeOverId === beforeId && !isInvalidDropTarget;
  const isOverInside = activeOverId === insideId && !isInvalidDropTarget;
  const isOverAfter = activeOverId === afterId && !isInvalidDropTarget;

  const style = transform
    ? { transform: CSS.Translate.toString(transform) }
    : undefined;

  const progressRatio =
    directStepsTotal > 0 ? directStepsDone / directStepsTotal : 0;

  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: isDragging ? 0.42 : 1, y: 0 }}
      exit={{ opacity: 0, x: -12, transition: { duration: 0.16 } }}
      transition={{
        layout: { type: "spring", stiffness: 420, damping: 34 },
        opacity: { duration: 0.2, ease: [0.22, 1, 0.36, 1] },
        y: { type: "spring", stiffness: 380, damping: 30 },
      }}
      className="relative"
    >
      <div
        ref={setDragRef}
        style={style}
        className={cn(
          "group/row relative border-b border-border/45 transition-colors duration-150",
          !isSelfDragged && "hover:bg-foreground/3",
          isOverInside &&
          "bg-primary/8 ring-2 ring-inset ring-primary/60",
          isDraggingAny && isInvalidDropTarget && !isSelfDragged && "opacity-45",
        )}
      >
        {/* Top insertion indicator */}
        <AnimatePresence>
          {isOverBefore && (
            <motion.div
              aria-hidden="true"
              initial={{ scaleX: 0.7, opacity: 0 }}
              animate={{ scaleX: 1, opacity: 1 }}
              exit={{ scaleX: 0.7, opacity: 0 }}
              transition={{ duration: 0.14 }}
              className="pointer-events-none absolute top-0 right-3 z-20 h-0.5 origin-left rounded-full bg-primary shadow-[0_0_8px_var(--primary)]"
              style={{ left: `${indentPx + 14}px` }}
            >
              <span className="absolute -top-0.75 -left-1 size-2 rounded-full bg-primary" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Bottom insertion indicator */}
        <AnimatePresence>
          {isOverAfter && (
            <motion.div
              aria-hidden="true"
              initial={{ scaleX: 0.7, opacity: 0 }}
              animate={{ scaleX: 1, opacity: 1 }}
              exit={{ scaleX: 0.7, opacity: 0 }}
              transition={{ duration: 0.14 }}
              className="pointer-events-none absolute right-3 bottom-0 z-20 h-0.5 origin-left rounded-full bg-primary shadow-[0_0_8px_var(--primary)]"
              style={{ left: `${indentPx + 14}px` }}
            >
              <span className="absolute -top-0.75 -left-1 size-2 rounded-full bg-primary" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Three droppable slots mounted only while dragging so clicks pass freely */}
        {isDraggingAny && !isInvalidDropTarget && (
          <div className="pointer-events-none absolute inset-0 z-10 flex flex-col">
            <div ref={setBeforeRef} className="pointer-events-auto h-1/4 w-full" />
            <div ref={setInsideRef} className="pointer-events-auto h-2/4 w-full" />
            <div ref={setAfterRef} className="pointer-events-auto h-1/4 w-full" />
          </div>
        )}

        {/* Depth guide rails */}
        {visualDepth > 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 flex"
          >
            {Array.from({ length: visualDepth }).map((_, index) => (
              <span
                key={index}
                className="h-full w-6 border-r border-border/35"
              />
            ))}
          </div>
        )}

        <div
          className="flex min-h-12 items-center gap-1.5 px-2.5 py-2 sm:gap-2 sm:px-3.5"
          style={indentPx > 0 ? { paddingLeft: indentPx + 12 } : undefined}
        >
          {/* Drag handle */}
          <button
            type="button"
            aria-label={`Drag "${quest.title}"`}
            {...attributes}
            {...listeners}
            className="flex size-7 shrink-0 cursor-grab items-center justify-center rounded-md text-muted-foreground/50 opacity-70 transition-colors hover:bg-accent/70 hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing sm:opacity-45 sm:group-hover/row:opacity-100"
          >
            <GripVerticalIcon className="size-4" aria-hidden="true" />
          </button>

          {/* Expand / collapse chevron */}
          {hasChildren ? (
            <button
              type="button"
              onClick={() => onToggleExpand(quest.id)}
              aria-expanded={isExpanded}
              aria-label={`${isExpanded ? "Collapse" : "Expand"} "${quest.title}"`}
              className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <motion.span
                animate={{ rotate: isExpanded ? 90 : 0 }}
                transition={{ type: "spring", stiffness: 460, damping: 28 }}
                className="flex items-center justify-center"
              >
                <ChevronRightIcon className="size-4" aria-hidden="true" />
              </motion.span>
            </button>
          ) : (
            <span className="size-7 shrink-0" aria-hidden="true" />
          )}

          {/* Status toggle */}
          <QuestStatusToggle
            status={quest.status}
            title={quest.title}
            onToggle={() => onToggleStatus(quest)}
          />

          {/* Main clickable title area */}
          <button
            type="button"
            onClick={() => onSelect(quest)}
            className="group/title flex min-w-0 flex-1 flex-col gap-0.5 rounded-md py-0.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <span
                className={cn(
                  "truncate text-sm font-medium transition-colors duration-200 group-hover/title:text-primary sm:text-[15px]",
                  quest.status === "DONE" &&
                  "text-muted-foreground line-through decoration-muted-foreground/60",
                  quest.status === "PAUSED" && "text-muted-foreground",
                )}
              >
                {quest.title}
              </span>

              {isBeyondCap && (
                <Badge
                  variant="outline"
                  className="h-5 rounded-full px-1.5 font-mono text-[10px] text-muted-foreground"
                >
                  L{depth + 1}
                </Badge>
              )}

              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
                  typeMeta.className,
                )}
              >
                <TypeIcon className="size-2.5" aria-hidden="true" />
                {quest.type === "REPEAT" && quest.timesPerWeek
                  ? `${quest.timesPerWeek}×/wk`
                  : typeMeta.label}
              </span>

              {category && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border/55 bg-background/55 px-2 py-0.5 text-[11px] font-medium text-foreground/85">
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: category.color }}
                    aria-hidden="true"
                  />
                  <span className="max-w-28 truncate">{category.name}</span>
                </span>
              )}
            </span>

            {quest.description && (
              <span
                className={cn(
                  "line-clamp-1 max-w-2xl text-xs leading-relaxed text-muted-foreground",
                  quest.status === "DONE" && "opacity-70",
                )}
              >
                {quest.description}
              </span>
            )}
          </button>

          {/* Direct child progress pill with animated fill bar */}
          {directStepsTotal > 0 && (
            <Tooltip>
              <TooltipTrigger
                render={
                  <span
                    className="hidden shrink-0 items-center gap-1.5 rounded-full border border-border/55 bg-background/55 px-2 py-1 text-[11px] font-medium tabular-nums text-muted-foreground md:inline-flex"
                    aria-label={`${directStepsDone} of ${directStepsTotal} steps done`}
                  />
                }
              >
                <span className="relative h-1.5 w-8 overflow-hidden rounded-full bg-muted">
                  <motion.span
                    className={cn(
                      "absolute inset-y-0 left-0 rounded-full",
                      progressRatio === 1 ? "bg-success" : "bg-primary",
                    )}
                    initial={false}
                    animate={{ width: `${Math.round(progressRatio * 100)}%` }}
                    transition={{ type: "spring", stiffness: 280, damping: 28 }}
                  />
                </span>
                <span>
                  {directStepsDone}/{directStepsTotal}
                </span>
              </TooltipTrigger>
              <TooltipContent>
                {directStepsDone} of {directStepsTotal} steps done
              </TooltipContent>
            </Tooltip>
          )}

          {/* Quick row actions */}
          <div className="flex shrink-0 items-center gap-0.5">
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onStartAddStep(quest.id)}
                    aria-label={`Add step to "${quest.title}"`}
                    className="size-8 rounded-full text-muted-foreground opacity-100 transition-opacity hover:text-foreground sm:opacity-0 sm:group-hover/row:opacity-100 sm:focus-visible:opacity-100"
                  />
                }
              >
                <PlusIcon className="size-4" aria-hidden="true" />
              </TooltipTrigger>
              <TooltipContent>Add step</TooltipContent>
            </Tooltip>

            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`More actions for "${quest.title}"`}
                    className="size-8 rounded-full text-muted-foreground hover:text-foreground"
                  />
                }
              >
                <MoreHorizontalIcon className="size-4" aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onClick={() => onSelect(quest)}>
                  <PencilIcon className="size-3.5" aria-hidden="true" />
                  Edit details
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onStartAddStep(quest.id)}>
                  <PlusIcon className="size-3.5" aria-hidden="true" />
                  Add step
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onMove(quest)}>
                  <ArrowRightLeftIcon className="size-3.5" aria-hidden="true" />
                  Move / reparent
                </DropdownMenuItem>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>Set status</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuItem
                      onClick={() => onSetStatus(quest, "ACTIVE")}
                    >
                      Active
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => onSetStatus(quest, "PAUSED")}
                    >
                      Paused
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => onSetStatus(quest, "DONE")}
                    >
                      Done
                    </DropdownMenuItem>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive focus:bg-destructive/10 focus:text-destructive"
                  onClick={() => onDelete(quest)}
                >
                  <Trash2Icon className="size-3.5" aria-hidden="true" />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>

      {/* Animated nested subtree */}
      <AnimatePresence initial={false}>
        {hasChildren && isExpanded && (
          <motion.div
            key={`children-${quest.id}`}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <ul>
              <AnimatePresence initial={false}>
                {children.map((child) => (
                  <QuestTreeRow
                    key={child.quest.id}
                    node={child}
                    categoriesById={categoriesById}
                    expandedIds={expandedIds}
                    isDraggingAny={isDraggingAny}
                    draggedId={draggedId}
                    invalidDropTargetIds={invalidDropTargetIds}
                    activeOverId={activeOverId}
                    onToggleExpand={onToggleExpand}
                    onToggleStatus={onToggleStatus}
                    onSetStatus={onSetStatus}
                    onSelect={onSelect}
                    onStartAddStep={onStartAddStep}
                    onMove={onMove}
                    onDelete={onDelete}
                  />
                ))}
              </AnimatePresence>
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  );
}
