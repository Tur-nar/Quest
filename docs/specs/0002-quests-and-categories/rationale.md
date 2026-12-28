# 0002. Quests, nested steps, and manual categories: Rationale

> Decision record for [index.md](index.md). Skipped during `/develop`.

## Context

> ⚠️ Premise note: Spec [0001-authentication](../0001-authentication/index.md) is currently `In Progress` (built, awaiting `/check verify` and `/test`). This spec assumes its session cookie auth, `ResponseInterceptor`, `AllExceptionsFilter`, `ZodValidationPipe`, and `AppShell` contract are intact. Also, soft deletes carry well known risks (ghost rows, stale parent links, accidentally resurrecting older deleted children); this design mitigates those explicitly with `deletedBatchId`, orphan promotion on restore, and per user transaction advisory locks. Finally, `GET /api/quests` is intentionally unpaginated per the roadmap because a single personal account has modest Quest counts; revisit pagination if active counts grow into the thousands.

Phase 1 of Quest requires turning the authenticated placeholder landing screen into a working personal workspace where a user can organize Quests, unlimited nested Steps, and manual Categories, and verify that a three level tree survives a browser refresh. The core technical forces are:

- **Arbitrary depth with strong consistency**: Quests and Steps share one concept and can nest arbitrarily deep. Any move or reparent must guarantee no cycles (a Quest inside itself or its own descendant), even if two move requests arrive at the same time.
- **Reversible yet clean deletion**: Users want quick recovery via an immediate Undo toast and a Trash view, plus a real Delete forever button when they want clutter gone permanently. Deleting a parent Quest must not accidentally resurrect a child Step that was deleted days earlier.
- **Single user privacy**: Every Quest and Category belongs to one verified user. Cross user IDs on route params or body foreign keys (`parentId`, `categoryId`) must never leak whether another user's record exists.
- **Fast daily interaction across devices**: Adding a Quest or Step should take seconds. Users need both drag and drop reordering/reparenting and an accessible keyboard/mobile Move dialog, plus full detail editing without losing their place in the tree.
- **Incremental alignment with future phases**: Phase 2 attaches Entries and photos to `Quest`; Phase 6 turns `REPEAT` Quests into streaks and timezone aware email reminders. Phase 1 should keep those fields ready without building Phase 2 or Phase 6 workflows early.

## Options considered

### Option 1: Self referential `Quest` table with materialized path column and dialog only moves

Store `parentId` alongside a string `path` column (for example `/root/child/grandchild/`) so subtree queries use `LIKE`, and skip drag and drop in favor of a Move dialog and up/down buttons.

**Pros**:
- Fast subtree reads and cycle checks without recursive CTEs.
- Fewer frontend dependencies and simpler browser testing with no drag and drop layer.

**Cons**:
- Moving a large subtree requires rewriting `path` on every descendant and keeping two columns (`parentId` and `path`) strictly in sync.
- Gives up direct drag and drop manipulation, which the engineer wants in the tree UI.

### Option 2: Self referential `Quest` table with per user advisory locked transactions, `deletedBatchId` soft deletes, flat list API, and `@dnd-kit/core` tree UI

Keep `parentId` as the single source of truth for hierarchy, use PostgreSQL `WITH RECURSIVE` CTEs inside a transaction guarded by `pg_advisory_xact_lock(hashtextextended(userId, 0))` for cycle checks and soft delete cascades, tag each soft delete with `deletedBatchId`, return a flat list to the browser to build the tree in memory, and pair `@dnd-kit/core` drag and drop with an accessible Move dialog.

**Pros**:
- Single source of truth for parent links with zero path drift risk.
- Bulletproof concurrency safety against opposite move race cycles and duplicate `sortOrder` values with zero extra tables.
- Clean batch scoped restore prevents accidentally resurrecting previously deleted Steps, while `onDelete: Cascade` handles permanent delete cleanly.
- Fast, responsive client side tree interaction supporting mouse, touch, and keyboard.

**Cons**:
- Requires raw parameterized SQL (`$queryRaw`) for the recursive CTEs and advisory lock.
- `@dnd-kit/core` adds a new frontend dependency and needs coordinate aware testing.
- Unpaginated flat list assumes personal scale (hundreds rather than tens of thousands of active Quests).

### Option 3: Separate `quests` and `steps` tables with fixed nesting depth

Model top level Quests in one table and Steps in a second table (or limit nesting to 3 levels via separate join tables) to simplify foreign keys.

**Pros**:
- Avoids self referential relations and recursive cycle checks altogether.

**Cons**:
- Directly violates the roadmap requirement of unlimited nesting depth and "Steps are Quests inside another Quest; one set of code."
- Duplicates CRUD, Entry relations (Phase 2), and move logic across multiple tables.

## Rationale

Option 2 fits Quest's constraints best because it honors the single table `parentId` model from the roadmap without taking on the dual column drift of a materialized path (Option 1) or the duplicated schema of separate tables (Option 3).

Because PostgreSQL runs every tree mutation under a single user scoped `pg_advisory_xact_lock`, concurrent opposite moves (`A -> B` and `B -> A`) cannot interleave and create a cycle, and contiguous integer `sortOrder` reindexing stays exact without introducing fractional indexing complexity. Pairing `deletedBatchId` with orphan promotion on restore solves the two worst failure modes of soft deletes: accidentally resurrecting older deleted children and trapping a restored Step behind a still trashed parent. Finally, building the UI with `@dnd-kit/core` alongside an explicit Move/Reparent dialog gives both tactile desktop drag and drop and reliable keyboard/mobile accessibility while keeping `AppShell`, `LiquidCard`, and Base UI shadcn primitives consistent across the app.

## Design choices settled during architect review

- **Delete forever**: Added at engineer request (`DELETE /api/quests/:id/permanent`, restricted to already trashed Quests with `409` otherwise, relying on PostgreSQL `onDelete: Cascade`).
- **Status and `REPEAT` fields in Phase 1**: Editable immediately in Phase 1 (`ACTIVE`, `PAUSED`, `DONE` with `doneOn`; `REPEAT` with `timesPerWeek` 1 to 7 default `3` and optional `reminderTime`), clearing type or status specific fields when switching away.
- **Categories location**: Managed inside a dialog opened from `/quests`, keeping Phase 1 focused on one primary workspace without introducing a separate route. Existing `category` table stays untouched; deleting even the last Category is allowed and sets affected Quests to Uncategorized.
- **Progress counting**: Counts direct active child Steps only (`"3 of 7 steps done"`), keeping parent summaries simple and readable.
- **Tool discovery outcome**: Checked the marketplace and web for `@dnd-kit/core` Agent Skills and MCP servers. No official MCP server or first party skill exists (only third party community snippets), so the build uses the existing `frontend-design` skill and official `@dnd-kit/core` docs.
- **Swagger deferral**: `@nestjs/swagger` is deferred until Phase 3 cleanup to keep Phase 1 focused on working Quests and Categories.
