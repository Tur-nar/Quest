# Verify: entries and photos · spec 0003 · updated 2026-12-29
_Steps derived from spec 0003 acceptance criteria and value sourcing table. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual
- [ ] Open `/quests`, click a Quest to open `QuestDetailSheet`, switch between `Details` and `Entries` tabs; confirm `Details` keeps edits when switching back and `Save changes` footer hides on `Entries` → AC-13
- [ ] Click `Add entry` on a Quest, stage a JPG and a `.heic` photo (plus note, confidence 1 to 5, and minutes), confirm `.heic` shows the `Converts on save` fallback tile in non Safari browsers, reorder staged photos with arrows, and save; confirm the entry renders in `Entries` and on `/timeline` with signed thumbnails → AC-4, AC-7, AC-9, AC-10, AC-13, AC-15
- [ ] Try saving a blank entry (no note, no confidence, no minutes, no photo) and confirm an inline error blocks submission → AC-4, AC-13
- [ ] Try adding a file larger than 10 MB or a 6th photo and confirm the client rejects it before upload → AC-10, AC-13
- [ ] Edit an entry, remove an existing photo and add a new photo; confirm removal is staged until Save and runs in order: upload new files, `PATCH` fields, attach new media, delete removed media; confirm retries skip already completed steps → AC-5, AC-10, AC-11, AC-13
- [ ] Click a thumbnail to open `MediaLightbox`; test `ArrowLeft`, `ArrowRight`, `Escape`, `Download` (signed `fl_attachment` URL), and `Remove photo` (removing the last photo on a note less entry displays the `ENTRY_EMPTY` message clearly) → AC-11, AC-13, AC-15
- [ ] On `/quests`, click the circle status toggle and the row menu `Set status -> Done`; confirm the Quest turns `DONE` immediately and shows a toast with an `Add proof` action → AC-14
- [ ] Open `Mark as done with proof` from the row menu or `QuestDetailSheet`; submit with blank proof and confirm `PATCH` marks the Quest `DONE` without calling `POST /entries`; repeat with a note/photo and confirm retry skips repeating `PATCH` if `POST` fails → AC-14
- [ ] Add 25+ rated entries plus unrated entries with minutes on a `GROWTH` Quest; toggle `30d`, `90d`, and `All` on `ConfidenceChart`; confirm 0 points renders an empty state card, 1 point renders a visible dot, and `totalMinutes` sums unrated entries too → AC-8, AC-13
- [ ] Visit `/timeline` from the enabled sidebar link; verify day group headers use `me.settings.timezone` (`Today`, `Yesterday` with `Africa/Lagos` fallback), test search, Quest, Category (including `UNCATEGORIZED`), Type, `Photos only`, and date range filters, reload the page with query params, and paginate with `Load more` → AC-7, AC-15
- [ ] Delete an entry and click `Undo` on the toast to restore it; soft delete a Quest from `/quests` and confirm its entries disappear from `/timeline`, then restore from `/trash` and confirm its entries return → AC-6, AC-7, AC-15

## Commands
- [x] `cd backend && npx prisma migrate status` → confirms `20261229205000_add_entries_and_media` is applied and schema is up to date → AC-1
- [x] `cd backend && npm test` → all unit tests pass (env validation, `StorageService`, `MediaService`, `EntriesService`) → AC-2, AC-4, AC-5, AC-6, AC-8, AC-9, AC-10, AC-11
- [x] `cd backend && NODE_OPTIONS=--experimental-vm-modules npm run test:e2e -- entries-media.e2e-spec.ts quests-tree.e2e-spec.ts` → PostgreSQL CHECK constraints, keyset cursor pagination stability on identical `happenedOn`, ownership (`404`), max 5 photos (`409`), duplicate `publicId` (`409`), `ENTRY_EMPTY` (`422`), and permanent Quest delete subtree media cleanup all pass → AC-1, AC-3, AC-4, AC-6, AC-7, AC-10, AC-11, AC-12
- [x] `cd backend && npx tsc --noEmit && npm run build` → compiles cleanly with zero errors → AC-1..AC-14
- [x] `cd frontend && npm test && npx tsc --noEmit && npm run lint && npm run build` → Vitest tests pass, zero type or lint errors, and `/timeline` builds with `cacheComponents: true` → AC-13, AC-14, AC-15
- [x] Send unauthenticated request (`401`), unverified user request (`403 EMAIL_NOT_VERIFIED`), malformed UUID (`422`), foreign Quest or Entry ID (`404`), and path traversal `publicId` (`422`) to `/api/entries*`, `/api/timeline`, and `/api/media*` → AC-3, AC-10
- [x] Send 21 `POST /api/media/signature` calls within 60 seconds for the same user → 21st returns `429 RATE_LIMITED` with `Retry-After` header → AC-9
- [ ] Start backend with all three `CLOUDINARY_*` vars unset in development → single startup warning logged, `POST /api/media/signature` and media attach return `503 MEDIA_UNAVAILABLE`, text only Entry creation succeeds, and reads return `null` media URLs → AC-2
- [x] Set `NODE_ENV=production` with any `CLOUDINARY_*` var unset → `validateEnv` fails startup loudly → AC-2

## Value sourcing checks
- [x] Create an Entry without `happenedOn` for a user in `Pacific/Auckland` vs `Africa/Lagos` around midnight UTC → `happenedOn` defaults to today in the user's own timezone (fallback `Africa/Lagos`) → AC-4
- [x] Submit `happenedOn` or `doneOn` set to tomorrow in `UserSettings.timezone` → rejected with `422 VALIDATION_ERROR` → AC-4, AC-14
- [x] Confirm `POST /api/quests/:id/entries` always saves `source: "MANUAL"` even if caller sends another field (strict Zod rejects unknown `source`) → AC-4
- [ ] Confirm `PATCH /api/entries/:id` and `DELETE /api/media/:id` derive `ENTRY_EMPTY` under `FOR UPDATE` row lock from normalized `note`, `confidence`, `minutes`, and attached `Media` count → AC-5, AC-11
- [x] Confirm `POST /api/media/signature` generates `publicId` as `quest/<userId>/<uuid>`, excludes `maxBytes` from signature, and passes key `media:<userId>` to shared Redis rate limiter → AC-9
- [ ] Confirm `POST /api/entries/:id/media` maps Cloudinary `heif` format to `image/heic` and persists verified `bytes`, `width`, `height`, and `sortOrder` → AC-10
- [x] Confirm `GET /api/timeline` returns joined `quest` title, type, status, and `category` chip in the same query without N+1 → AC-7
- [x] Confirm `GET /api/quests/:id/confidence?range=30d` covers `[today - 29d, today]` in user timezone, rounds `averageConfidence` to 1 decimal (`null` when 0 rated), and includes unrated entries in `totalMinutes` → AC-8

## Acceptance-criteria coverage
- AC-1: migration status, DB integration test
- AC-2: env unit tests, `StorageService` unit tests, unconfigured Cloudinary check
- AC-3: DB integration ownership tests, auth/guard HTTP checks
- AC-4: `EntriesService` unit/DB tests, UI create & blank checks, value sourcing checks
- AC-5: `EntriesService` `ENTRY_EMPTY` unit test, UI staged edit check
- AC-6: soft delete/restore unit/DB tests, Undo UI check
- AC-7: same day keyset pagination DB test, `/timeline` filter & trash coupling UI checks
- AC-8: confidence summary unit test, `ConfidenceChart` UI check
- AC-9: `StorageService` & `MediaService` unit tests, 21st request `429` HTTP check
- AC-10: `MediaService` unit/DB tests, `MediaPicker` validation & UI retry check
- AC-11: `MediaService` delete media unit/DB tests, `MediaLightbox` removal check
- AC-12: `StorageService` chunked destroy unit test, permanent Quest delete DB integration test
- AC-13: `QuestDetailSheet` tabs, `MediaPicker`, `EntryFormDialog`, `MediaLightbox`, `ConfidenceChart` UI checks
- AC-14: future `doneOn` backend check, `EntryFormDialog` Vitest retry/empty test, toast `Add proof` UI check
- AC-15: `/timeline` build, sidebar link, `ApiError`, Vitest tests, and Trash invalidation UI check
