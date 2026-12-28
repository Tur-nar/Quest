# 0002. Quests, nested steps, and manual categories

**Date**: 2026-12-27
**Status**: In Progress

## Summary

This spec defines the rest of Phase 1 for Quest: creating and editing Quests and unlimited nested Steps, moving and reordering them safely, soft deleting with Undo and Trash (plus Restore and Delete forever), managing manual Categories, and interacting with everything through a tree view on `/quests`. All data stays private to the signed in, verified user, and every tree change runs inside a safe database transaction so moves can never create loops. Building starts from the database migration through the API into a working tree UI, then adds the detail sheet, category manager, drag and drop, Trash, and tests.

## Requirements

**User stories**:
- As a user, I want to create Quests with nested Steps of any depth and see my tree survive a browser refresh so that I can break big goals into concrete parts.
- As a user, I want to reorder and reparent Quests and Steps with either drag and drop or a Move dialog so that I can reorganize on desktop, keyboard, or mobile without accidentally creating loops.
- As a user, I want to soft delete a Quest with an immediate Undo option, restore items later from Trash, or permanently delete items I no longer need so that mistakes are reversible while clutter stays removable.
- As a user, I want to create, rename, recolor, and delete my own Categories right from `/quests` so that my Quests stay organized without leaving the main workspace.
- As a user, I want to filter my tree by Category, type, status, and title search, and edit full Quest details in a side sheet so that finding and updating work takes only a few seconds.

**Acceptance criteria**:
- **AC-1**: The Prisma 7 migration adds `QuestType` (`ONCE`, `GROWTH`, `REPEAT`), `QuestStatus` (`ACTIVE`, `PAUSED`, `DONE`), and the `quest` table using Prisma `String` (`TEXT`) UUID columns (matching `Category.id`) with `parentId` self relation (`onDelete: Cascade`), `userId` (`onDelete: Cascade`), `categoryId` (`onDelete: SetNull`), `deletedAt`, `deletedBatchId`, and indexes `(userId, deletedAt, parentId, sortOrder)`, `(userId, deletedBatchId)`, and `(categoryId)`, leaving the existing `category` table and its SQL expression unique index unchanged.
- **AC-2**: Every `/api/quests*` and `/api/categories*` endpoint requires a valid Better Auth session (`401` if unauthenticated) and a verified email (`403` with explicit `code: "EMAIL_NOT_VERIFIED"` if unverified), scopes every query to `session.user.id`, and returns `404` when a route `:id`, body `parentId`, or body `categoryId` does not exist or belongs to another user. Malformed UUID route params return `422` (`VALIDATION_ERROR`).
- **AC-3**: Users can list active Quests as a flat ordered array (`GET /api/quests`, sorted by `sortOrder ASC, createdAt ASC, id ASC`), create a top level Quest or nested Step (`POST /api/quests`, always starting as `ACTIVE`, locked under the per user advisory lock), read one active Quest with its active direct child counts (`GET /api/quests/:id`), and update fields (`PATCH /api/quests/:id` with a strict Zod schema that rejects `parentId`, `userId`, `deletedAt`, `deletedBatchId`, and `sortOrder`). Changing `type` away from `REPEAT` clears `timesPerWeek` and `reminderTime` to `null`; setting `type` to `REPEAT` defaults `timesPerWeek` to `3` when omitted or `null`; leaving `DONE` clears `doneOn` to `null`; entering `DONE` uses the supplied `doneOn` or today's date in `UserSettings.timezone` (wrapped in try/catch falling back to `Africa/Lagos`). Empty `{}` `PATCH` returns `200` as a no op.
- **AC-4**: Request bodies and `:id` params validate through the shared `ZodValidationPipe` returning `422` (`title` trimmed 1 to 120 chars, `description` up to 2000 chars with whitespace only normalized to `null`, `timesPerWeek` int 1 to 7, `reminderTime` 24 hour `HH:mm`, `doneOn` real calendar `YYYY-MM-DD` stored as UTC midnight, category `name` trimmed 1 to 40 chars, category `color` `#RRGGBB` hex). Sending `timesPerWeek` or `reminderTime` on a non `REPEAT` Quest, or sending `doneOn` on a non `DONE` Quest, returns `422`. Creating or renaming a Category to a name matching another of the user's Categories ignoring case returns `409` (`CATEGORY_EXISTS`).
- **AC-5**: Users can move or reorder any active Quest or Step via `POST /api/quests/:id/move` (`{ parentId, sortOrder }`), running under a per user PostgreSQL transaction advisory lock. Moving a Quest into itself, into any of its own descendants (even under concurrent opposite moves), or under a soft deleted parent returns `409` (`QUEST_CYCLE` or `PARENT_DELETED`) without mutating data; moving a soft deleted Quest returns `404`. `sortOrder` is evaluated **after** removing the moving item from its source list (clamped to `0..siblingsWithoutSelf.length`). Successful moves reindex contiguous integer `sortOrder` values (`0, 1, 2, ...`) in both old and new sibling lists and return `{ quest, affectedSiblings }` containing only rows whose `parentId` or `sortOrder` changed (`[]` on a no op move).
- **AC-6**: `DELETE /api/quests/:id` soft deletes the target Quest and all of its currently active descendants in one advisory locked transaction using a shared `deletedAt` timestamp and generated `deletedBatchId` UUID (leaving any already deleted descendants with their original values), and reindexes the parent's remaining active siblings (handling `parentId IS NULL` explicitly).
- **AC-7**: `GET /api/quests/trash` returns the user's deleted root batches sorted by `deletedAt DESC, id ASC` (items whose `deletedAt` is set and whose parent is either null, active, or deleted under a different `deletedBatchId`) with both `descendantCount` (same batch descendants) and `totalCascadeCount` (all descendants regardless of batch). `POST /api/quests/:id/restore` accepts batch roots only (`409 NOT_BATCH_ROOT` for a non root member of a deleted batch), restores only rows sharing that item's `deletedBatchId`, always assigns `sortOrder = MAX + 1` in the destination active sibling list, and if its parent is still deleted or missing promotes it to root (`parentId: null`) returning `promotedToRoot: true`.
- **AC-8**: `DELETE /api/quests/:id/permanent` permanently deletes a soft deleted Quest and cascades to all of its descendants in PostgreSQL; calling it on an active (non trashed) Quest returns `409` (`QUEST_NOT_DELETED`).
- **AC-9**: Users can list (`GET /api/categories`), create (`POST /api/categories`), edit (`PATCH /api/categories/:id`), and delete (`DELETE /api/categories/:id`) their own Categories, including deleting their very last Category, which sets `categoryId` to `null` on affected Quests (`onDelete: SetNull`).
- **AC-10**: The `/quests` page builds the Quest tree client side in one linear pass from `GET /api/quests`, supports unlimited nesting with visual indentation capped at level 6 (showing a compact depth badge beyond level 6), shows direct child Step progress (`"3 of 7 steps done"`) without ever auto completing the parent, supports quick inline creation for root Quests and nested Steps, and persists expanded Quest IDs per user in `localStorage` so a three level tree and its expand state survive a refresh.
- **AC-11**: Clicking a Quest opens a side sheet to view and edit title, description, type, status, `doneOn`, category, `timesPerWeek`, and `reminderTime`, plus quick actions to add a child Step, move, or delete. The row status button toggles `ACTIVE` or `PAUSED` to `DONE`, and `DONE` back to `ACTIVE` (full 3 way status selection sits in the side sheet and row menu). A filter bar combines Category (including **Uncategorized**), Type, Status, and title only search with AND logic while keeping ancestor chains visible (hiding non matching children of a matching parent) and temporarily expanded without overwriting persisted `localStorage` expansion state. A Manage Categories dialog on `/quests` handles category creation, editing, color picking, and deletion.
- **AC-12**: Users can reorganize the tree using both `@dnd-kit/core` drag and drop (three droppable slots per row: top reorder before, center nest inside, bottom reorder after, plus a top level drop zone; drag errors roll back cleanly with a toast) and an accessible Move/Reparent dialog (primary keyboard and mobile reparent tool, disabling the Quest itself and its descendants as targets).
- **AC-13**: Deleting a Quest shows an immediate Undo toast using the existing `@base-ui/react` `Toast` component (ensuring `<ToastProvider>` and `<ToastViewport>` are mounted) that calls `POST /api/quests/:id/restore`. A collapsible Trash section on `/quests` loads `GET /api/quests/trash` and offers Restore (noting when a Step was promoted to root) and Delete forever (with an `AlertDialog` that warns if `totalCascadeCount > descendantCount` because separately trashed child batches will also be destroyed).
- **AC-14**: Automated backend tests prove: another user cannot read, update, move, delete, restore, or permanent delete a Quest or reference another user's `parentId` or `categoryId` (`404`); unverified users receive `403`; self parenting and descendant loops are rejected (`409`); concurrent opposite moves cannot form a cycle; `deletedBatchId` restore only restores its own batch and promotes orphaned Steps to root; permanent delete rejects active Quests (`409`); duplicate case insensitive category names return `409`; and deleting a category sets `categoryId` to `null`. Frontend tests cover tree building, filter ancestor preservation, `localStorage` expansion persistence, and the three level create/edit/move/delete/restore flow.

## Decision

**Chosen option**: Option 2: Self referential `Quest` table with per user advisory locked transactions, `deletedBatchId` soft deletes, flat list API, and `@dnd-kit/core` tree UI

Add a single `Quest` model using `parentId` on the same table (reusing the existing `Category` table unchanged), protect tree mutations with a per user PostgreSQL advisory lock and parameterized recursive CTEs, track soft delete actions with `deletedBatchId` plus explicit permanent deletion from Trash, and deliver a responsive `/quests` tree workspace powered by `@dnd-kit/core` alongside an accessible Move dialog, side sheet editor, and Manage Categories dialog.

**Implementation skills**: `frontend-design` (`anthropics/skills`, `.agents/skills/frontend-design/`) · `prisma-client-api` (`prisma/skills`, `.agents/skills/prisma-client-api/`) · `prisma-cli` (`prisma/skills`, `.agents/skills/prisma-cli/`)

## Rationale

Reasoning and options: see [rationale.md](rationale.md).

## Feature design

**Data model sketch**:

| Entity (Table) | Primary Key | Fields and Nullability | Foreign Keys and Cardinality | Indexes and Constraints |
| :--- | :--- | :--- | :--- | :--- |
| `User` (`user`, existing) | `id` (`String`) | Existing Better Auth fields + `onboarded` (`Boolean`) | 1 to N `Quest` (`onDelete: Cascade`), 1 to N `Category` (`onDelete: Cascade`) | Existing unique `email` |
| `Category` (`category`, existing) | `id` (`String`, UUID) | `userId` (`String`), `name` (`String`), `color` (`String`), `createdAt` (`DateTime`) | N to 1 `User` (`onDelete: Cascade`), 1 to N `Quest` (`onDelete: SetNull`) | Existing expression unique index `category_user_lower_name_key` on `("userId", LOWER("name"))`, index on `userId` |
| `Quest` (`quest`, new) | `id` (`String`, UUID text) | `userId` (`String`), `parentId` (`String?`), `categoryId` (`String?`), `title` (`String`, 1 to 120 chars trimmed), `description` (`String?`, max 2000 chars), `type` (`QuestType`: `ONCE` \| `GROWTH` \| `REPEAT`, default `ONCE`), `status` (`QuestStatus`: `ACTIVE` \| `PAUSED` \| `DONE`, default `ACTIVE`), `timesPerWeek` (`Int?`, 1 to 7, `REPEAT` only), `reminderTime` (`String?`, `HH:mm`, `REPEAT` only), `doneOn` (`DateTime? @db.Date`), `sortOrder` (`Int`, default `0`), `deletedAt` (`DateTime?`), `deletedBatchId` (`String?`, UUID text), `createdAt` (`DateTime`), `updatedAt` (`DateTime`) | N to 1 `User` (`onDelete: Cascade`), N to 1 `Quest?` via `parentId` (`"QuestTree"`, `onDelete: Cascade`), 1 to N `Quest` (`steps`), N to 1 `Category?` via `categoryId` (`onDelete: SetNull`) | Index `(userId, deletedAt, parentId, sortOrder)`, index `(userId, deletedBatchId)`, index `(categoryId)` |

- All UUID columns on `Quest` (`id`, `parentId`, `categoryId`, `deletedBatchId`) stay Prisma `String` (`TEXT`) without `@db.Uuid`, matching `Category.id` in `backend/prisma/schema.prisma`, so foreign keys and raw SQL comparisons never mismatch types.
- Use `prisma migrate dev` to create the migration cleanly without modifying the existing `20261227143934_init_auth` migration, and verify `prisma migrate status` reports zero drift against `category_user_lower_name_key`.
- Because `onDelete: Cascade` handles permanent deletion directly in PostgreSQL, deleting a trashed root Quest removes all of its descendants cleanly inside one statement.

**State transitions**:

Quest status lifecycle (independent of child Step statuses; a parent is never auto completed):

```
ACTIVE <──> PAUSED
  │           │
  └────> DONE <┘
          │
          └──> ACTIVE or PAUSED (clears doneOn to null)
```

Quest deletion lifecycle:

```
active (deletedAt = null, deletedBatchId = null)
  └─ DELETE /api/quests/:id ──> trashed (deletedAt = now, deletedBatchId = batchUuid)
                                  ├─ POST /api/quests/:id/restore ──> active
                                  │     (only rows matching deletedBatchId;
                                  │      promotes to parentId = null if parent is still trashed/missing)
                                  └─ DELETE /api/quests/:id/permanent ──> removed from DB (cascade)
```

**API surface**:

Prefix is `/api`. All responses use the existing `ResponseInterceptor` envelope `{ success: true, data }` and `AllExceptionsFilter` envelope `{ success: false, error: { code, message, issues? } }`.

| Endpoint | Method | Key inputs | Key outputs | Auth | Key errors |
|---|---|---|---|---|---|
| `/api/quests` | GET | None | `QuestDto[]` (flat active list ordered by `sortOrder, createdAt, id`) | Session + verified email | `401`, `403` `EMAIL_NOT_VERIFIED` |
| `/api/quests/trash` | GET | None | `TrashBatchDto[]` (deleted root items ordered by `deletedAt DESC, id ASC`) | Session + verified email | `401`, `403` `EMAIL_NOT_VERIFIED` |
| `/api/quests` | POST | `title` (req), `parentId?`, `categoryId?`, `description?`, `type?`, `timesPerWeek?`, `reminderTime?` (always `ACTIVE`) | Created `QuestDto` (`201`) | Session + verified email | `401`, `403`, `404` foreign/missing `parentId` or `categoryId`, `409` `PARENT_DELETED`, `422` validation |
| `/api/quests/:id` | GET | Route param `id` (UUID) | `QuestDetailDto` (flattened `QuestDto` + active `directStepsTotal`, `directStepsDone`) | Session + verified email | `401`, `403`, `404` missing/foreign/deleted, `422` bad UUID |
| `/api/quests/:id` | PATCH | Strict partial: `title?`, `description?`, `categoryId?` (nullable), `type?`, `status?`, `timesPerWeek?` (nullable), `reminderTime?` (nullable), `doneOn?` (nullable `YYYY-MM-DD`) | Updated `QuestDto` (`200`) | Session + verified email | `401`, `403`, `404` missing/foreign/deleted or foreign `categoryId`, `422` validation or extra keys |
| `/api/quests/:id/move` | POST | `parentId: string \| null` (req), `sortOrder: number` (int >= 0, req) | `{ quest: QuestDto, affectedSiblings: { id, parentId, sortOrder }[] }` (`200`, changed rows only) | Session + verified email | `401`, `403`, `404` missing/foreign/deleted quest or missing/foreign parent, `409` `QUEST_CYCLE` or `PARENT_DELETED`, `422` validation |
| `/api/quests/:id` | DELETE | Route param `id` (UUID) | `{ id, deletedBatchId, deletedCount }` (`200`) | Session + verified email | `401`, `403`, `404` missing/foreign/already deleted, `422` bad UUID |
| `/api/quests/:id/restore` | POST | Route param `id` (UUID, batch root only) | `{ quest: QuestDto, restoredCount: number, promotedToRoot: boolean }` (`200`) | Session + verified email | `401`, `403`, `404` missing/foreign, `409` `QUEST_NOT_DELETED` or `NOT_BATCH_ROOT`, `422` bad UUID |
| `/api/quests/:id/permanent` | DELETE | Route param `id` (UUID) | `{ id, permanentlyDeleted: true }` (`200`) | Session + verified email | `401`, `403`, `404` missing/foreign, `409` `QUEST_NOT_DELETED`, `422` bad UUID |
| `/api/categories` | GET | None | `CategoryDto[]` (`{ id, name, color }`, ordered by `createdAt ASC, name ASC`) | Session + verified email | `401`, `403` `EMAIL_NOT_VERIFIED` |
| `/api/categories` | POST | `name` (req, trimmed 1 to 40 chars), `color?` (`#RRGGBB`) | Created `CategoryDto` (`201`) | Session + verified email | `401`, `403`, `409` `CATEGORY_EXISTS`, `422` validation |
| `/api/categories/:id` | PATCH | `name?`, `color?` | Updated `CategoryDto` (`200`) | Session + verified email | `401`, `403`, `404` missing/foreign, `409` `CATEGORY_EXISTS`, `422` validation |
| `/api/categories/:id` | DELETE | Route param `id` (UUID) | `{ id, deleted: true }` (`200`) | Session + verified email | `401`, `403`, `404` missing/foreign, `422` bad UUID |

**DTO shapes**:
- `QuestDto`: `{ id, parentId, categoryId, title, description, type, status, timesPerWeek, reminderTime, doneOn, sortOrder, createdAt, updatedAt }` (`doneOn` as `YYYY-MM-DD` or `null`; `deletedAt` and `deletedBatchId` omitted).
- `QuestDetailDto`: `{ ...QuestDto, directStepsTotal: number, directStepsDone: number }` (counts strictly scoped to `deletedAt: null`).
- `TrashBatchDto`: `{ id, parentId, categoryId, title, type, status, deletedAt, deletedBatchId, descendantCount, totalCascadeCount }`.
- `CategoryDto`: `{ id, name, color }` (matches existing `MeResponse.categories`).

Notes on routing and validation:
- Declare `@Get('trash')` **above** `@Get(':id')` in `QuestsController` so NestJS never treats `"trash"` as a Quest UUID.
- Validate route `:id` params and body UUID fields using the shared `ZodValidationPipe` with a UUID schema returning `422` (`VALIDATION_ERROR`) so malformed IDs never throw Prisma `500` errors.
- Format `doneOn` in API responses strictly as UTC midnight `YYYY-MM-DD` string (or `null`), validating real calendar dates (rejecting values like `2026-02-31`).
- On `PATCH /api/quests/:id`, reject `timesPerWeek`/`reminderTime` when resulting `type !== 'REPEAT'` and reject `doneOn` when resulting `status !== 'DONE'` with `422`; default `timesPerWeek: null` to `3` when `type === 'REPEAT'`; default `doneOn: null` to user local today when `status === 'DONE'`; normalize whitespace only `description` to `null`; return `200` no op on empty `{}`.

**Value sourcing**:

| Action | Value produced / displayed | Source |
|---|---|---|
| Every authenticated read or write | Owner `userId` filter | Better Auth `@Session() session.user.id` (never request body, query, or params) |
| Verified email gate | `403 EMAIL_NOT_VERIFIED` check | `user.emailVerified` queried from PostgreSQL inside `VerifiedEmailGuard` |
| Create Quest or Step | Initial `sortOrder` | `MAX(sortOrder) + 1` (or `0` if none) among the user's active siblings sharing `parentId` inside the transaction |
| Create or update `REPEAT` Quest | `timesPerWeek` default | Explicit request value when supplied; otherwise `3` when `type` becomes `REPEAT` (including `null` on `PATCH`), and `null` when switching away from `REPEAT` |
| Mark Quest `DONE` | `doneOn` date | Explicit `doneOn` (`YYYY-MM-DD`, real calendar check) if supplied; otherwise today's calendar date formatted with `Intl.DateTimeFormat('en-CA', { timeZone })` using `UserSettings.timezone` inside `try/catch` falling back to `DEFAULT_TIMEZONE` (`"Africa/Lagos"`) |
| Soft delete Quest subtree | `deletedAt` and `deletedBatchId` | Server `new Date()` and `crypto.randomUUID()` inside the soft delete transaction |
| Trash list (`GET /api/quests/trash`) | `descendantCount` and `totalCascadeCount` per batch | SQL counts for same batch descendants (`deletedBatchId = root.deletedBatchId`) and all descendants regardless of batch, excluding the root row, with zero N+1 |
| Restore batch root | `promotedToRoot`, `parentId`, and `sortOrder` | Rejected with `409 NOT_BATCH_ROOT` if target's parent shares its `deletedBatchId`; sets `parentId = null` and `promotedToRoot = true` if parent is trashed or missing; always assigns `sortOrder = MAX + 1` in the destination active sibling list |
| Create Category without explicit color | `color` hex value | Validated `#RRGGBB` from request if supplied; otherwise `STARTER_CATEGORIES[existingCount % STARTER_CATEGORIES.length].color` |
| Duplicate Category error | `409 CATEGORY_EXISTS` | Caught Prisma `P2002` violation on SQL expression index `category_user_lower_name_key` |
| Parent Quest progress text | `"X of Y steps done"` | Derived client side from direct active child Steps (`status === 'DONE'` divided by total direct active child Steps) |
| Tree expand/collapse persistence | Set of expanded Quest IDs | Browser `localStorage` key `quest:expanded:${userId}` (missing key expands all root Quests; stored `[]` keeps all collapsed; adding a Step auto expands its parent; adding a root Quest leaves expansion unchanged) |
| Filtered tree visibility | Ancestor chain expansion | Computed in memory during active search or filter without mutating the persisted `localStorage` expansion set |
| Tree visual indentation | Indentation offset and overflow badge | True tree depth computed while building the tree; visual indent capped at level 6 with a compact `L<depth>` pill beyond level 6 |
| Move dialog disabled targets | Non selectable parent options | Set containing the moving Quest's own `id` and all of its descendants derived from the loaded flat list |

**Key invariants**:
- No user can ever read, mutate, reference as `parentId`, or reference as `categoryId` a record belonging to another user (returns `404`).
- `parentId` can never equal `id` and can never point to any descendant of `id` or to a soft deleted Quest.
- Create, move, soft delete, restore, and permanent delete transactions acquire `tx.$executeRaw\`SELECT pg_advisory_xact_lock(hashtextextended(${userId}::text, 0::bigint))\`` (using `$executeRaw`, not `$queryRaw`, because `pg_advisory_xact_lock` returns `void`) so concurrent tree writes for one user serialize strictly and cannot create race cycles, duplicate `sortOrder` values, or active children under a newly deleted parent.
- Cycle checks and descendant subtree lookups use parameterized PostgreSQL `WITH RECURSIVE` CTEs through tagged `$queryRaw` (never `$queryRawUnsafe`, and `parentId IS NOT DISTINCT FROM` when matching nullable parents).
- Active sibling `sortOrder` stays contiguous (`0, 1, 2, ...`) per `(userId, parentId)` group after create, move, soft delete, and restore.
- Restoring a Quest only accepts a batch root and only restores rows with the exact same `deletedBatchId`, never resurrecting a child Step that was deleted separately earlier.
- Permanent deletion (`DELETE /api/quests/:id/permanent`) requires `deletedAt IS NOT NULL` (`409` otherwise).
- Deleting a parent Quest never deletes or mutates a `Category`; deleting a `Category` sets `categoryId` to `null` on all referencing Quests (`onDelete: SetNull`).
- A parent Quest's `status` is never changed automatically when its Steps are marked `DONE`.
- Every mutation hook updates or invalidates the relevant TanStack Query keys (`POST /api/quests/:id/move` patches `questKeys.list()` directly via `setQueryData` using `{ quest, affectedSiblings }` to avoid a redundant refetch; other mutations invalidate `questKeys.list()`, `questKeys.trash()`, `categoryKeys.list()`, and `meKeys.profile()` when categories change) in `onSuccess` so UI state stays synchronized across `/quests` and the shell.

**Security model**:
- **Scope**: Single owner personal workspace (`Quest` and `Category`). No multi tenant orgs, roles, or public sharing in v1.
- **Auth and verification**: Global Better Auth `AuthGuard` enforces authentication (`401`). A reusable `VerifiedEmailGuard` checks `user.emailVerified` in PostgreSQL and throws `new ForbiddenException({ code: 'EMAIL_NOT_VERIFIED', message: '...' })` (because `AllExceptionsFilter` defaults plain strings to `FORBIDDEN`), matching `/api/me/onboarding` and `/api/me/settings` while leaving `UsersController` unchanged so existing auth tests stay green.
- **Enumeration resistance**: Missing records and records owned by another user both return `404` across route params and foreign key body references (`parentId`, `categoryId`).
- **SQL safety**: All raw SQL uses Prisma tagged template `$queryRaw` with bound parameters only.
- **Logging**: Never log Quest descriptions, user emails, or raw SQL params in error logs.
- **Input bounds**: `title` (120 chars), `description` (2000 chars), category `name` (40 chars), category `color` (`#RRGGBB`), `sortOrder` (non negative integer clamped to sibling array length on move).

**UI design specification** (guided by `frontend-design` and existing `LiquidGlass` / Base UI primitives):
- **Layout**: Replace `QuestsPlaceholderView` inside `frontend/app/(app)/quests/page.tsx` with the full `QuestsWorkspaceView`, reusing `AppShell`, `AppSidebar`, `LiquidCard`, `LiquidGlass`, and existing Base UI shadcn primitives (`Sheet`, `Dialog`, `AlertDialog`, `Select`, `Input`, `Textarea`, `Badge`, `Button`, `Tooltip`, `Checkbox`, `DropdownMenu`, `Toast`). Do not install `@radix-ui/*`.
- **Header and controls**: Clean page header with title "Quests", subtle summary count, **Manage Categories** button, and primary **New Quest** action. Compact filter bar with debounced title search, Category filter, Type filter, Status filter, and a Clear Filters button when active.
- **Tree view**: Each row shows a drag handle (for `@dnd-kit/core`), expand/collapse chevron (with smooth Framer Motion reveal honoring `prefers-reduced-motion`), status toggle button (`ACTIVE`/`PAUSED`/`DONE` with accessible label), title, subtle Type badge (`ONCE`, `GROWTH`, `REPEAT`), Category color dot pill, direct child progress pill (`"3/7"` with tooltip `"3 of 7 steps done"`), and quick row actions (`Add step`, `Move`, `Edit`, `Delete`). Visual indent caps at level 6 with a subtle depth badge (`L7`, `L8`, ...) beyond level 6.
- **Drag and drop feedback**: Use `@dnd-kit/core` with `PointerSensor` (`distance: 6` so clicks still open the sheet or toggle expand), `TouchSensor` (`delay: 200`, `tolerance: 5`), and `KeyboardSensor`. Mount three thin droppable slots inside each row (top reorder before, center nest inside, bottom reorder after) showing a crisp horizontal insertion line for before/after drops and a subtle ring for nest drops. Block dropping a Quest into itself or any visible descendant with a clear visual cue. Add a top level drop zone for moving a Step back to root, and keep the Move/Reparent dialog as the primary keyboard and mobile reparent tool.
- **Quick inline create**: Pressing "New Quest" opens a compact inline input at the top of the tree (Enter submits, Escape cancels). Clicking "Add step" on any row inserts an inline child input directly beneath that row and auto expands the parent.
- **Quest detail side sheet**: Clicking a Quest title opens a right side `Sheet` to view and edit title, description, type, status, `doneOn` (shown when `DONE`), category (or Uncategorized), `timesPerWeek` and `reminderTime` (shown when `REPEAT`), plus actions for Add Step, Move/Reparent, and Delete. Uses React Hook Form + Zod with clear inline validation messages.
- **Move/Reparent dialog**: Select a new parent ("Top level (no parent)" or any active Quest excluding self and descendants, indented by depth) and position within target siblings (First, Last, or 1 based position mapped to 0 based `sortOrder`).
- **Manage Categories dialog**: Lists the user's Categories with color dot, inline edit for name and color swatches (preset palette + custom `#RRGGBB` input), create form, and delete button with confirmation noting affected Quests become Uncategorized.
- **Undo toast and Trash section**: Deleting a Quest fires a `@base-ui/react` `Toast` notification (ensure `<ToastProvider>` and `<ToastViewport>` are mounted in `AppShell` or root layout) with an **Undo** button calling `POST /api/quests/:id/restore`. Below the tree sits a collapsible **Trash** section showing deleted root batches sorted newest first with date deleted, `descendantCount`, **Restore** button (toasts `"Restored to top level"` if `promotedToRoot` is true), and **Delete forever** button guarded by an `AlertDialog` (explicitly warning when `totalCascadeCount > descendantCount` that separately trashed child batches will also be permanently deleted).
- **States and accessibility**: Skeleton loading rows on initial fetch, friendly empty state with CTA when zero Quests exist, filtered empty state with Clear Filters button, error state with Retry button, visible focus rings, `aria-expanded` on chevrons, light and dark mode compatibility using theme tokens only.

**Configuration required**:
- No new environment variables or external service credentials are required.
- Add `@dnd-kit/core` and `@dnd-kit/utilities` to `frontend/package.json` (verify React 19 peer dependency compatibility before installing).

**Critical test scenarios**:
- Happy path (three level tree + persistence): create root Quest, add level 2 Step, add level 3 Step, collapse and expand, refresh browser, verify full tree structure and expansion state survive refresh, verifies **AC-1**, **AC-3**, **AC-10**
- Happy path (edit, repeat fields, status/doneOn, category lifecycle): edit Quest in side sheet, toggle `REPEAT` with `timesPerWeek` and `reminderTime` then switch to `ONCE` confirming both clear to `null`, mark `DONE` verifying `doneOn` defaults to user timezone date, create/rename/delete a Category verifying Quests become Uncategorized, verifies **AC-3**, **AC-4**, **AC-9**, **AC-11**
- Happy path (move, reorder, drag and drop): reorder siblings and reparent a Step via both Move dialog and `@dnd-kit/core` drag and drop verifying contiguous `sortOrder` and immediate UI reconciliation, verifies **AC-5**, **AC-12**
- Failure case (cycle detection and concurrent opposite moves): attempt moving a Quest into itself, into a grandchild, and run two concurrent opposite moves (`A -> B` and `B -> A`) confirming at most one succeeds and the other receives `409` with no cycle formed, verifies **AC-5**, **AC-14**
- Failure case (soft delete batch restore, orphan promotion, permanent delete guard): delete a child Step separately, then delete its parent with another active child; restore the parent and confirm only the second child returns; restore the first child separately and confirm it promotes to root (`parentId: null, promotedToRoot: true`); confirm permanent delete rejects active Quests with `409` and cascades on trashed Quests, verifies **AC-6**, **AC-7**, **AC-8**, **AC-13**, **AC-14**
- Failure case (validation and duplicate category): invalid `title`, invalid `reminderTime`, invalid `#RRGGBB`, or invalid `doneOn` returns `422`; duplicate category name differing only by case returns `409`, verifies **AC-4**, **AC-9**, **AC-14**
- Auth and permission: unauthenticated calls return `401`; unverified user receives `403` `EMAIL_NOT_VERIFIED`; user B attempting to read, update, move, delete, restore, permanent delete, or reference user A's `parentId` or `categoryId` receives `404`, verifies **AC-2**, **AC-14**

## Build plan

Delivery approach: **Tracer Bullet** (from `docs/scope/scope.md`). Stand up the database schema and a thin working slice through API and tree UI first, then thicken with full editing, categories, drag and drop, Trash, and thorough tests.

1. **Prisma 7 schema migration and shared `VerifiedEmailGuard`**: Add `QuestType`, `QuestStatus`, `Quest` (using Prisma `String` UUID columns matching `Category.id`, `deletedBatchId`, and indexes), and back relations on `User` and `Category` in `backend/prisma/schema.prisma`. Run `prisma migrate dev` and `prisma generate`, then verify `prisma migrate status` reports zero drift on `category_user_lower_name_key`. Add a reusable `VerifiedEmailGuard` in `backend/src/common/guards/` throwing `new ForbiddenException({ code: 'EMAIL_NOT_VERIFIED', message: '...' })` (leaving `UsersController` unchanged). Satisfies **AC-1**, **AC-2**.
2. **Backend `CategoriesModule` and core `QuestsModule` CRUD**: Scaffold `CategoriesModule` (`GET/POST/PATCH/DELETE /api/categories`, catching `P2002` as `409 CATEGORY_EXISTS`, cycling `STARTER_CATEGORIES` colors when omitted) and core `QuestsModule` (`GET /api/quests`, `POST /api/quests` under per user `tx.$executeRaw` advisory lock, `GET /api/quests/:id`, strict `PATCH /api/quests/:id` rejecting protected tree fields), plus Zod DTOs (real calendar `doneOn` validation) and `UUID` param validation returning `422`. Enforce `VerifiedEmailGuard`, ownership `404` on `:id`/`parentId`/`categoryId`, `REPEAT` field clearing/defaulting, and `doneOn` defaulting using `UserSettings.timezone` with `try/catch` fallback to `Africa/Lagos`. Satisfies **AC-2**, **AC-3**, **AC-4**, **AC-9**.
3. **Backend tree mutations (`move`, soft delete, `trash`, `restore`, `permanent`)**: Add `POST /api/quests/:id/move` with per user `tx.$executeRaw` `pg_advisory_xact_lock`, parameterized `WITH RECURSIVE` CTE cycle check, `409` (`QUEST_CYCLE` or `PARENT_DELETED`), post removal `sortOrder` clamping and contiguous reindexing (`IS NOT DISTINCT FROM` for null parents), and `{ quest, affectedSiblings }` changed rows response. Add `DELETE /api/quests/:id` (recursive CTE soft delete with shared `deletedAt` and `deletedBatchId` + sibling reindex), `GET /api/quests/trash` (declared before `:id`, sorted `deletedAt DESC, id ASC`, returning `descendantCount` and `totalCascadeCount`), `POST /api/quests/:id/restore` (batch root only returning `409 NOT_BATCH_ROOT` otherwise, batch scoped restore assigning `MAX + 1` `sortOrder`, orphan promotion to root with `promotedToRoot`), and `DELETE /api/quests/:id/permanent` (`409 QUEST_NOT_DELETED` if still active, cascade delete if trashed). Satisfies **AC-5**, **AC-6**, **AC-7**, **AC-8**.
4. **Frontend thin vertical slice (`/quests` tree view and quick create)**: Add `frontend/types/quest.types.ts`, `frontend/lib/api/quests.api.ts`, `frontend/lib/api/categories.api.ts`, `questKeys`/`categoryKeys` in `frontend/constants/query-keys.ts`, TanStack Query hooks in `frontend/hooks/quests/` and `frontend/hooks/categories/`, and a pure `buildQuestTree` helper (with unit tests). Replace `QuestsPlaceholderView` with the tree view inside `AppShell`, supporting expand/collapse persisted in `localStorage` (`quest:expanded:${userId}`), direct child progress display (`"3 of 7 steps done"`), visual indent capped at level 6 with depth badge, status toggle, and quick inline create for root Quests and nested Steps. Satisfies **AC-10**.
5. **Frontend detail side sheet, filter bar, and Manage Categories dialog**: Add the right side `Sheet` editor for full Quest details (React Hook Form + Zod, `REPEAT` conditional fields, `doneOn` picker/input when `DONE`, category select), the search/filter bar (Category, Type, Status, debounced title search preserving ancestor chains without altering persisted expansion state), and the **Manage Categories** dialog (create, edit name/color swatches, delete with confirmation). Satisfies **AC-4**, **AC-9**, **AC-11**.
6. **Frontend drag and drop (`@dnd-kit/core`), Move dialog, Undo toast, and Trash section**: Install `@dnd-kit/core` and `@dnd-kit/utilities` (verifying React 19 compatibility). Implement row drag handles with three droppable slots per row (reorder before, nest inside, reorder after), root drop zone, disabled invalid targets, `setQueryData` cache reconciliation using `{ quest, affectedSiblings }` with rollback on error, and keyboard/touch sensors. Add the accessible Move/Reparent dialog (excluding self and descendants, 1 based UI position mapped to 0 based `sortOrder`), `@base-ui/react` `Toast` Undo notification after delete (confirming `<ToastProvider>`/`<ToastViewport>` are mounted), and collapsible Trash section displaying deleted batches with Restore (showing promoted to root notice) and Delete forever (`AlertDialog` warning when `totalCascadeCount > descendantCount`). Satisfies **AC-12**, **AC-13**.
7. **Automated backend and frontend test suite**: Add backend unit and integration tests covering ownership `404` across all endpoints and body FKs, unverified `403`, `422` validation, `409` duplicate category, self/descendant cycle rejection, concurrent opposite move serialization, `deletedBatchId` batch delete/restore, orphan promotion, permanent delete `409` on active Quest, category delete `SetNull`, and `doneOn` timezone derivation. Add frontend tests for `buildQuestTree`, ancestor preserving filters, `localStorage` expansion persistence, and the end to end three level tree flow. Run lint, typecheck, tests, and build on both apps. Satisfies **AC-1** through **AC-14**.

## Consequences

**Positive**:
- A single self referential `Quest` table keeps queries, API routes, and tree building simple for unlimited Step nesting.
- Per user `pg_advisory_xact_lock` plus recursive CTEs completely eliminate race condition cycles and N+1 queries during tree writes.
- `deletedBatchId` guarantees Restore brings back exactly what a single delete action hid, while Delete forever lets users clear unwanted Trash items cleanly.
- Combining `@dnd-kit/core` drag and drop with an accessible Move dialog keeps reordering smooth on mouse, touch, and keyboard alike.
- Building directly on existing Base UI shadcn primitives, `LiquidCard`, `AppShell`, and `ZodValidationPipe` avoids duplicating plumbing or visual language.

**Negative / tradeoffs**:
- Loading the entire active tree as a flat list means revisiting pagination/virtualization if a power user ever accumulates thousands of Quests.
- Soft delete requires remembering to filter `deletedAt: null` on every active query and future Phase 2 Entry/AI query against `Quest`.
- Per user advisory locks serialize concurrent tree writes for the same user (negligible for one human, though worth knowing if bulk AI imports arrive later).
- `@dnd-kit/core` introduces a new frontend dependency that needs React 19 peer verification and careful Playwright testing for pointer coordinates.
- Having `DELETE /api/quests/:id/permanent` means permanent deletion cannot be undone; the UI must keep it behind a clear confirmation `AlertDialog` inside Trash.

**Neutral**:
- Existing `backend/AGENTS.md` §8 mentions class validator `ValidationPipe`, whereas spec 0001 and the codebase use `ZodValidationPipe` (`422`); this spec continues using `ZodValidationPipe`.
- `GET /api/me` continues returning `categories`; when a user creates, updates, or deletes a Category in `/quests`, invalidate both `categoryKeys.list()` and `meKeys.profile()`.
- Full Entry logging, photo uploads, streaks, reminders, AI auto category/breakdown, and `@nestjs/swagger` stay deferred to later roadmap phases.

## Follow-up

- [ ] Finish `/check verify authentication` and `/test authentication` for spec `0001-authentication` (still `in-progress` in `docs/scope/scope.md`) before closing Phase 1.
- [ ] Reconcile `backend/AGENTS.md` so it reflects NestJS 11, `ZodValidationPipe`, and the `0001` auth conventions (still lists NestJS 12 / class validator / `/health/live`).
- [ ] Revisit `GET /api/quests` pagination or virtualization if single user active Quest counts approach 1,000+ rows.
- [ ] Verify `@dnd-kit/core` and `@dnd-kit/utilities` React 19 compatibility on npm before installing in build step 6.
- [ ] Add `GET /api/quests` and `Category` updates to Swagger once `@nestjs/swagger` is introduced in Phase 3.
