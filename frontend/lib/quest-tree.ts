import type {
  QuestDto,
  QuestFilters,
  QuestTreeNode,
} from "@/types/quest.types";

export function compareQuests(a: QuestDto, b: QuestDto): number {
  if (a.sortOrder !== b.sortOrder) {
    return a.sortOrder - b.sortOrder;
  }
  if (a.createdAt !== b.createdAt) {
    return a.createdAt < b.createdAt ? -1 : 1;
  }
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function buildQuestTree(quests: QuestDto[]): QuestTreeNode[] {
  const byId = new Map<string, QuestDto>();
  const childrenMap = new Map<string | null, QuestDto[]>();

  for (const quest of quests) {
    byId.set(quest.id, quest);
    const parentKey = quest.parentId;
    const bucket = childrenMap.get(parentKey);
    if (bucket) {
      bucket.push(quest);
    } else {
      childrenMap.set(parentKey, [quest]);
    }
  }

  // Promote any unexpected orphan whose parent isn't in the active list to root safely.
  const roots: QuestDto[] = [];
  for (const quest of quests) {
    if (quest.parentId === null || !byId.has(quest.parentId)) {
      roots.push(quest);
    }
  }
  roots.sort(compareQuests);

  for (const list of childrenMap.values()) {
    list.sort(compareQuests);
  }

  const buildNode = (quest: QuestDto, depth: number, seen: Set<string>): QuestTreeNode => {
    seen.add(quest.id);
    const rawChildren = childrenMap.get(quest.id) ?? [];
    const childNodes: QuestTreeNode[] = [];
    let directStepsDone = 0;

    for (const child of rawChildren) {
      if (seen.has(child.id)) {
        continue;
      }
      if (child.status === "DONE") {
        directStepsDone += 1;
      }
      childNodes.push(buildNode(child, depth + 1, seen));
    }

    return {
      quest,
      depth,
      children: childNodes,
      directStepsTotal: rawChildren.length,
      directStepsDone,
    };
  };

  const seen = new Set<string>();
  return roots.map((root) => buildNode(root, 0, seen));
}

export function hasActiveFilters(filters: QuestFilters): boolean {
  return (
    filters.search.trim().length > 0 ||
    filters.categoryId !== "ALL" ||
    filters.type !== "ALL" ||
    filters.status !== "ALL"
  );
}

export function matchesQuestFilters(
  quest: QuestDto,
  filters: QuestFilters,
): boolean {
  const query = filters.search.trim().toLowerCase();
  if (query.length > 0 && !quest.title.toLowerCase().includes(query)) {
    return false;
  }

  if (filters.categoryId === "UNCATEGORIZED") {
    if (quest.categoryId !== null) {
      return false;
    }
  } else if (filters.categoryId !== "ALL") {
    if (quest.categoryId !== filters.categoryId) {
      return false;
    }
  }

  if (filters.type !== "ALL" && quest.type !== filters.type) {
    return false;
  }

  if (filters.status !== "ALL" && quest.status !== filters.status) {
    return false;
  }

  return true;
}

export interface FilteredTreeResult {
  nodes: QuestTreeNode[];
  tempExpandedIds: Set<string>;
}

/**
 * Keeps matching nodes and their ancestor chains visible.
 * Non matching children of a matching parent stay hidden unless they match themselves.
 */
export function filterQuestTree(
  roots: QuestTreeNode[],
  filters: QuestFilters,
): FilteredTreeResult {
  const tempExpandedIds = new Set<string>();

  if (!hasActiveFilters(filters)) {
    return { nodes: roots, tempExpandedIds };
  }

  const prune = (node: QuestTreeNode): QuestTreeNode | null => {
    const keptChildren: QuestTreeNode[] = [];
    for (const child of node.children) {
      const prunedChild = prune(child);
      if (prunedChild) {
        keptChildren.push(prunedChild);
      }
    }

    const selfMatches = matchesQuestFilters(node.quest, filters);
    if (!selfMatches && keptChildren.length === 0) {
      return null;
    }

    if (keptChildren.length > 0) {
      tempExpandedIds.add(node.quest.id);
    }

    return {
      ...node,
      children: keptChildren,
    };
  };

  const nodes: QuestTreeNode[] = [];
  for (const root of roots) {
    const pruned = prune(root);
    if (pruned) {
      nodes.push(pruned);
    }
  }

  return { nodes, tempExpandedIds };
}

export function getDescendantIds(
  quests: QuestDto[],
  targetId: string,
): Set<string> {
  const childrenMap = new Map<string, string[]>();
  for (const quest of quests) {
    if (!quest.parentId) {
      continue;
    }
    const list = childrenMap.get(quest.parentId);
    if (list) {
      list.push(quest.id);
    } else {
      childrenMap.set(quest.parentId, [quest.id]);
    }
  }

  const descendants = new Set<string>();
  const stack = [...(childrenMap.get(targetId) ?? [])];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current || descendants.has(current)) {
      continue;
    }
    descendants.add(current);
    const next = childrenMap.get(current);
    if (next) {
      for (const childId of next) {
        stack.push(childId);
      }
    }
  }

  return descendants;
}

export function flattenTreeForSelect(
  roots: QuestTreeNode[],
  excludeIds: Set<string>,
): { id: string; title: string; depth: number; disabled: boolean }[] {
  const result: {
    id: string;
    title: string;
    depth: number;
    disabled: boolean;
  }[] = [];

  const visit = (node: QuestTreeNode) => {
    const disabled = excludeIds.has(node.quest.id);
    result.push({
      id: node.quest.id,
      title: node.quest.title,
      depth: node.depth,
      disabled,
    });
    for (const child of node.children) {
      visit(child);
    }
  };

  for (const root of roots) {
    visit(root);
  }

  return result;
}

export function getExpandedStorageKey(userId: string): string {
  return `quest:expanded:${userId}`;
}

export function readExpandedIds(
  userId: string,
  allRootIds: string[],
): Set<string> {
  if (typeof window === "undefined") {
    return new Set(allRootIds);
  }
  try {
    const raw = window.localStorage.getItem(getExpandedStorageKey(userId));
    if (raw === null) {
      return new Set(allRootIds);
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return new Set(allRootIds);
    }
    return new Set(
      parsed.filter((item): item is string => typeof item === "string"),
    );
  } catch {
    return new Set(allRootIds);
  }
}

export function writeExpandedIds(userId: string, expanded: Set<string>): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(
      getExpandedStorageKey(userId),
      JSON.stringify(Array.from(expanded)),
    );
  } catch {
    // Ignore storage quota or private mode failures.
  }
}

export function computeDropTargetSortOrder(
  quests: QuestDto[],
  draggedId: string,
  targetId: string,
  slot: "before" | "inside" | "after",
): { parentId: string | null; sortOrder: number } | null {
  const target = quests.find((q) => q.id === targetId);
  if (!target) {
    return null;
  }

  if (slot === "inside") {
    const siblings = quests
      .filter((q) => q.parentId === target.id && q.id !== draggedId)
      .sort(compareQuests);
    return { parentId: target.id, sortOrder: siblings.length };
  }

  const destParentId = target.parentId;
  const siblingsWithoutDragged = quests
    .filter((q) => q.parentId === destParentId && q.id !== draggedId)
    .sort(compareQuests);

  const targetIndex = siblingsWithoutDragged.findIndex((q) => q.id === target.id);
  if (targetIndex === -1) {
    return null;
  }

  return {
    parentId: destParentId,
    sortOrder: slot === "before" ? targetIndex : targetIndex + 1,
  };
}
