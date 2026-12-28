# Verify: quests and categories · spec 0002 · updated 2026-12-27
_Steps derived from spec 0002 acceptance criteria and Value sourcing table. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual
- [ ] Open `/quests` unauthenticated and confirm redirect to `/sign-in`; call `/api/quests` without a session and expect `401` → AC-2
- [ ] Call `/api/quests` and `/api/categories` as an unverified user and expect `403` with `code: "EMAIL_NOT_VERIFIED"` → AC-2
- [ ] Create a root Quest with Quick Create, add a level 2 Step, add a level 3 Step, collapse and expand, refresh the page, and confirm the full three level tree and `localStorage` expansion state survive (`quest:expanded:${userId}`; empty array `[]` stays collapsed; adding a Step auto expands its parent; adding a root Quest leaves expansion unchanged) → AC-1, AC-3, AC-10
- [ ] Nest more than 6 levels deep and confirm visual indentation caps at level 6 with a compact `L<depth>` badge beyond level 6 → AC-10
- [ ] Mark one direct child Step done and confirm the parent displays `"X of Y steps done"` progress tooltip and bar without auto completing the parent → AC-10, AC-11
- [ ] Open a Quest row in the right side `Sheet`, switch `type` to `REPEAT` confirming `timesPerWeek` defaults to `3`, set `reminderTime` to `08:30`, save, then switch back to `ONCE` confirming both clear to `null` → AC-3, AC-4, AC-11
- [ ] Toggle a Quest to `DONE` confirming `doneOn` defaults to today in the user's `UserSettings.timezone` (invalid timezone falls back to `Africa/Lagos`), then toggle back to `ACTIVE` confirming `doneOn` clears to `null` → AC-3, AC-4, AC-11
- [ ] Test the filter bar (Category including Uncategorized, Type, Status, debounced title search with AND logic) confirming ancestor chains remain visible and temporarily expanded without overwriting persisted `localStorage` expansion state → AC-11
- [ ] Open **Manage Categories**, create a category without a custom color (confirm palette cycling), test creating a duplicate name ignoring case (`409 CATEGORY_EXISTS`), edit name and color, and delete the last category confirming affected Quests become Uncategorized (`categoryId: null`) → AC-4, AC-9, AC-11
- [ ] Drag and drop a Quest using `@dnd-kit/core` (before, inside, after slots plus top level drop zone), confirm invalid self and descendant drops are blocked, and confirm Move/Reparent dialog disables self and descendants while mapping 1 based position to 0 based `sortOrder` → AC-5, AC-12
- [ ] Delete a child Step separately, then delete its parent with another active child; click **Undo** on the `@base-ui/react` toast or open **Trash**; confirm the parent batch shows both `descendantCount` and `totalCascadeCount`; confirm restoring the parent restores only its own batch; confirm restoring the earlier child while parent is trashed promotes it to root (`promotedToRoot: true` and toast `"Restored to top level"`) → AC-6, AC-7, AC-13
- [ ] Open **Delete forever** on a trashed parent with an earlier separately trashed child and confirm the `AlertDialog` explicitly warns about destroying separately trashed child batches → AC-8, AC-13

## Commands
- [ ] `cd backend && npx prisma migrate status` → reports 2 migrations and database schema up to date with `category_user_lower_name_key` intact → AC-1
- [ ] `cd backend && npm test` → all unit tests pass (`quests.service.spec.ts`, `verified-email.guard.spec.ts`, and existing auth specs) → AC-2, AC-3, AC-4
- [ ] `cd backend && NODE_OPTIONS=--experimental-vm-modules npx jest --config ./test/jest-e2e.json test/quests-tree.e2e-spec.ts` → proves cross user `404` isolation, case insensitive `409 CATEGORY_EXISTS`, `SetNull` on category delete, `REPEAT` defaulting/clearing, `doneOn` timezone defaulting, cycle rejection, concurrent opposite move serialization, `deletedBatchId` batch restore, orphan promotion, and `409 QUEST_NOT_DELETED` on permanent delete → AC-2, AC-3, AC-5, AC-6, AC-7, AC-8, AC-9, AC-14
- [ ] `cd backend && npx tsc --noEmit && npm run build` → exits 0 → AC-1..AC-9
- [ ] `cd frontend && npx tsc --noEmit && npm run build` → exits 0 with `/quests` prerendered → AC-10..AC-13
- [ ] `cd frontend && npm run lint` → 0 errors in all new quest files (pre existing `hooks/use-mobile.ts` warning noted) → AC-10..AC-13

## Acceptance-criteria coverage
- AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8, AC-9, AC-10, AC-11, AC-12, AC-13, AC-14
