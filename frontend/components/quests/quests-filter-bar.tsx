"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { SearchIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { hasActiveFilters } from "@/lib/quest-tree";
import {
  DEFAULT_QUEST_FILTERS,
  type CategoryDto,
  type QuestFilters,
  type QuestStatus,
  type QuestType,
} from "@/types/quest.types";

interface QuestsFilterBarProps {
  filters: QuestFilters;
  categories: CategoryDto[];
  onChange: (next: QuestFilters) => void;
}

export function QuestsFilterBar({
  filters,
  categories,
  onChange,
}: QuestsFilterBarProps) {
  const [searchDraft, setSearchDraft] = useState(filters.search);
  const [prevPropSearch, setPrevPropSearch] = useState(filters.search);

  if (prevPropSearch !== filters.search) {
    setPrevPropSearch(filters.search);
    setSearchDraft(filters.search);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (searchDraft !== filters.search) {
        onChange({ ...filters, search: searchDraft });
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [searchDraft, filters, onChange]);

  const active = hasActiveFilters({ ...filters, search: searchDraft });

  const categoryLabel =
    filters.categoryId === "ALL"
      ? "All categories"
      : filters.categoryId === "UNCATEGORIZED"
        ? "Uncategorized"
        : (categories.find((c) => c.id === filters.categoryId)?.name ??
          "Category");

  const typeLabel =
    filters.type === "ALL"
      ? "All types"
      : filters.type === "ONCE"
        ? "Once"
        : filters.type === "GROWTH"
          ? "Growth"
          : "Repeat";

  const statusLabel =
    filters.status === "ALL"
      ? "All statuses"
      : filters.status === "ACTIVE"
        ? "Active"
        : filters.status === "PAUSED"
          ? "Paused"
          : "Done";

  return (
    <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
      <div className="relative min-w-0 flex-1 sm:min-w-52">
        <SearchIcon
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={searchDraft}
          onChange={(event) => setSearchDraft(event.target.value)}
          placeholder="Search quests and steps..."
          aria-label="Search quests by title"
          className="h-9 rounded-full border-border/60 bg-surface-field/80 pl-9 pr-8 backdrop-blur-md"
        />
        <AnimatePresence>
          {searchDraft.length > 0 && (
            <motion.button
              type="button"
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.7 }}
              transition={{ duration: 0.14 }}
              onClick={() => {
                setSearchDraft("");
                onChange({ ...filters, search: "" });
              }}
              aria-label="Clear search"
              className="absolute top-1/2 right-2 flex size-5 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <XIcon className="size-3.5" aria-hidden="true" />
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={filters.categoryId}
          onValueChange={(value) => {
            if (typeof value === "string") {
              onChange({ ...filters, categoryId: value });
            }
          }}
        >
          <SelectTrigger
            aria-label="Filter by category"
            className="h-9 min-w-36 rounded-full border-border/60 bg-surface-field/80 backdrop-blur-md"
          >
            <SelectValue placeholder="All categories">
              {categoryLabel}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All categories</SelectItem>
            <SelectItem value="UNCATEGORIZED">Uncategorized</SelectItem>
            {categories.map((category) => (
              <SelectItem key={category.id} value={category.id}>
                <span className="flex items-center gap-2">
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: category.color }}
                    aria-hidden="true"
                  />
                  <span>{category.name}</span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.type}
          onValueChange={(value) => {
            if (
              value === "ALL" ||
              value === "ONCE" ||
              value === "GROWTH" ||
              value === "REPEAT"
            ) {
              onChange({ ...filters, type: value as "ALL" | QuestType });
            }
          }}
        >
          <SelectTrigger
            aria-label="Filter by type"
            className="h-9 min-w-28 rounded-full border-border/60 bg-surface-field/80 backdrop-blur-md"
          >
            <SelectValue placeholder="All types">{typeLabel}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All types</SelectItem>
            <SelectItem value="ONCE">Once</SelectItem>
            <SelectItem value="GROWTH">Growth</SelectItem>
            <SelectItem value="REPEAT">Repeat</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={filters.status}
          onValueChange={(value) => {
            if (
              value === "ALL" ||
              value === "ACTIVE" ||
              value === "PAUSED" ||
              value === "DONE"
            ) {
              onChange({ ...filters, status: value as "ALL" | QuestStatus });
            }
          }}
        >
          <SelectTrigger
            aria-label="Filter by status"
            className="h-9 min-w-30 rounded-full border-border/60 bg-surface-field/80 backdrop-blur-md"
          >
            <SelectValue placeholder="All statuses">{statusLabel}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All statuses</SelectItem>
            <SelectItem value="ACTIVE">Active</SelectItem>
            <SelectItem value="PAUSED">Paused</SelectItem>
            <SelectItem value="DONE">Done</SelectItem>
          </SelectContent>
        </Select>

        <AnimatePresence>
          {active && (
            <motion.div
              initial={{ opacity: 0, scale: 0.88, x: -6 }}
              animate={{ opacity: 1, scale: 1, x: 0 }}
              exit={{ opacity: 0, scale: 0.88, x: -6 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            >
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearchDraft("");
                  onChange(DEFAULT_QUEST_FILTERS);
                }}
                className="h-9 gap-1 rounded-full px-3 text-muted-foreground hover:text-foreground"
              >
                <XIcon className="size-3.5" aria-hidden="true" />
                Clear filters
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
