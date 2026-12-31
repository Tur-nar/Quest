# 0003. Entries, private Cloudinary photos, timeline, and confidence chart

**Date**: 2026-12-28
**Status**: In Progress

## Summary

This spec defines Phase 2 for Quest: dated Entries (proof logs with notes, confidence ratings, time spent, and backdating), private photo uploads to Cloudinary directly from the browser or phone camera, a chronological `/timeline` page, a per Quest confidence trend chart, and an optional Mark as done sheet with date and photos. Every Entry and photo stays private to the signed in, verified user, verified server side against Cloudinary, and delivered through signed `authenticated` Cloudinary URLs with automatic format optimization (`f_auto,q_auto`) so phone `HEIC` photos render in every browser. The build follows your Tracer Bullet approach (thin end to end slice through database, API, and web first, then thickening) and keeps the existing Liquid Glass visual language across desktop and mobile.

## Requirements

**User stories**:
- As a user, I want to log dated Entries with optional notes, confidence (1 to 5), time spent, and up to 5 photos (including backdating past events) so that I have real proof of what happened.
- As a user, I want my photos uploaded directly from my phone or browser to private Cloudinary storage and served safely so that personal images never pass through my API server or leak publicly.
- As a user, I want to browse all my Entries chronologically on `/timeline` with search and filters, and inspect one Quest's Entries and confidence trend chart inside `QuestDetailSheet`, so that I can see progress over time.
- As a user, I want a fast one tap status toggle when checking off a Quest, plus an optional Mark as done sheet to attach a completion date, note, confidence, time, and photos when I want proof.
- As a user, I want deleting an Entry to offer an immediate Undo toast, and deleting or restoring a Quest to automatically hide or bring back its Entries without losing photos until permanent deletion.

**Acceptance criteria**:
- **AC-1**: The Prisma 7 migration adds the `EntrySource` enum (`MANUAL`, `AI_CAPTURE`) and the `entry` and `media` tables using UUID `String` primary keys matching `Category` and `Quest`, with `onDelete: Cascade` on `userId`, `questId`, and `entryId`, indexes for timeline and per Quest keyset pagination, a unique index on `media.publicId`, and PostgreSQL `CHECK` constraints enforcing `confidence` in `1..5` (or null) and `minutes` in `1..1440` (or null).
- **AC-2**: `backend/src/lib/env.ts` validates `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` as an all or nothing group (partial groups fail startup; all three unset passes validation in development or test and fails startup in production). `StorageService` logs a single startup warning when all three are unset (matching `MailService`). When Cloudinary is unconfigured or unreachable, `POST /api/media/signature`, `POST /api/entries/:id/media`, and `POST /api/quests/:id/entries` with non empty `mediaPublicIds` return HTTP `503` with `code: "MEDIA_UNAVAILABLE"`. Text only Entry creation and `DELETE /api/media/:id` still succeed, and reads or restore return existing `Media` rows with `thumbnailUrl: null`, `fullUrl: null`, and `downloadUrl: null` when Cloudinary is unset.
- **AC-3**: Every `/api/quests/:id/entries`, `/api/quests/:id/confidence`, `/api/entries*`, `/api/timeline`, and `/api/media*` endpoint requires a valid Better Auth session (`401` if unauthenticated) and a verified email via `VerifiedEmailGuard` (`403 EMAIL_NOT_VERIFIED` if unverified), scopes every query to `session.user.id`, and returns `404` when a Quest, Entry, or Media record does not exist, belongs to another user, or belongs to a soft deleted parent Quest (`quest.deletedAt IS NOT NULL`). Note that "active Quest" means `deletedAt IS NULL` (including `status` values `ACTIVE`, `PAUSED`, and `DONE`). Mutating a soft deleted Entry (`PATCH`, `DELETE`, `POST /media`, or `DELETE /api/media/:id`) returns `404`. Malformed UUID route params return `422 VALIDATION_ERROR`.
- **AC-4**: Users can create an Entry on any active Quest (`POST /api/quests/:id/entries`) with optional `happenedOn` (real `YYYY-MM-DD` calendar date, not nullable, defaulted to today in `UserSettings.timezone` with `Africa/Lagos` fallback, and rejected with `422 VALIDATION_ERROR` if later than today in that timezone), optional `note` (up to 5000 chars, whitespace only normalized to `null` via `trim() === "" ? null : value`), optional `confidence` (int `1..5`), optional `minutes` (int `1..1440`), and optional `mediaPublicIds` (up to 5 unique already uploaded signed Cloudinary public IDs, validated and checked against Cloudinary Admin API **outside** `$transaction()` and inserted atomically inside `$transaction()`). `source` is always set to `MANUAL` by the server. Creating an Entry with no note, no confidence, no minutes, and no verified `mediaPublicIds` is rejected with `422 ENTRY_EMPTY` so blank rows are never persisted.
- **AC-5**: Updating an Entry (`PATCH /api/entries/:id`) locks the `entry` row (`FOR UPDATE`), validates through `ZodValidationPipe` returning `422` on invalid fields or future `happenedOn`, and returns `422 ENTRY_EMPTY` if the edit would leave the Entry with zero content (no note, no confidence, no minutes, and zero attached `Media` rows). Empty `{}` `PATCH` returns `200` as a no op.
- **AC-6**: Deleting an Entry (`DELETE /api/entries/:id`) soft deletes it by setting `deletedAt` while keeping attached `Media` rows and Cloudinary assets intact (calling `DELETE` on an already deleted Entry returns `404`), and restoring (`POST /api/entries/:id/restore`, HTTP `200`) clears `deletedAt` (returning `404` if its parent Quest is deleted or missing, `409 ENTRY_NOT_DELETED` if the Entry is already active).
- **AC-7**: `GET /api/quests/:id/entries` and `GET /api/timeline` return `{ items, nextCursor }` using opaque base64url keyset cursors encoding `(happenedOn, createdAt, id)` with explicit SQL `::date` and `::timestamp(3)` casts, sorted newest first (`happenedOn DESC, createdAt DESC, id DESC`), with default limit `20` and max limit `50` (malformed cursor returns `422 VALIDATION_ERROR`). Both exclude soft deleted Entries and Entries under soft deleted Quests, include ordered `media` (`sortOrder ASC, createdAt ASC, id ASC`) with signed `authenticated` delivery URLs (`thumbnailUrl`, `fullUrl`, and `downloadUrl` with `fl_attachment`, or `null` when Cloudinary is unset). `GET /api/timeline` supports filtering by `questId` (unknown/foreign/deleted valid UUID returns empty `200`), `categoryId` (including `UNCATEGORIZED`), `type`, `hasPhotos` (strict `"true"` or `"false"`; omitted returns all), inclusive `from` and `to` dates (`from > to` returns `422 VALIDATION_ERROR`), and trimmed case insensitive `entry.note` `search` (max 120 chars).
- **AC-8**: `GET /api/quests/:id/confidence` accepts optional `range` (`30d` meaning `[today - 29d, today]`, `90d` meaning `[today - 89d, today]`, or `all`, defaulting to `90d`, evaluated in `UserSettings.timezone` with `Africa/Lagos` fallback). It queries all non deleted Entries on that active Quest in range where `confidence IS NOT NULL` ordered oldest first (`happenedOn ASC, createdAt ASC, id ASC`), sums `totalMinutes` across **all** non deleted Entries in range (including unrated Entries), and returns `{ points: [{ entryId, happenedOn, confidence, minutes }], totalRated, averageConfidence, totalMinutes }` where `averageConfidence` is rounded to 1 decimal place (`null` when `totalRated === 0`) without pagination truncation.
- **AC-9**: `POST /api/media/signature` (HTTP `200`) enforces a per user fixed window rate limit of 20 requests per minute using a shared Redis rate limit helper (passing key `media:<userId>` so `quest:rl:` is not doubled, with bounded in memory fallback returning `429` and `Retry-After`, always enabled regardless of `AUTH_RATE_LIMIT_ENABLED`), generates a server assigned `publicId` matching `quest/<userId>/<uuid>`, and returns `{ uploadUrl, cloudName, apiKey, timestamp, signature, publicId, type: "authenticated", allowedFormats: ["jpg", "jpeg", "png", "webp", "heic"], overwrite: false, maxBytes: 10485760 }`. The signed params passed to Cloudinary are exactly `{ timestamp, public_id, type: "authenticated", allowed_formats: "jpg,jpeg,png,webp,heic", overwrite: false }`; `maxBytes` is enforced by client pre check and server Admin API verification, not inside the signature.
- **AC-10**: `POST /api/entries/:id/media` (HTTP `201`) and the `mediaPublicIds` attach path on `POST /api/quests/:id/entries` first check Quest/Entry ownership, active status, duplicate entries inside the request array (`422 VALIDATION_ERROR`), and strict `publicId` regex `^quest/<escapedUserId>/[0-9a-f-]{36}$` (`422 VALIDATION_ERROR`). Next, **outside** `$transaction()`, they call Cloudinary Admin API with a 5 second timeout to verify `resource_type === "image"`, `type === "authenticated"`, allowed format (`jpg`, `jpeg`, `png`, `webp`, `heic`, `heif`), and `bytes <= 10485760` (`422 MEDIA_NOT_FOUND` on Cloudinary 404, `422 MEDIA_INVALID` on bad metadata/size, `503 MEDIA_UNAVAILABLE` on timeout/429/5xx). Finally, inside `$transaction()`, they lock the parent `entry` row `FOR UPDATE`, enforce max 5 photos (`409 MEDIA_LIMIT_EXCEEDED`), validate `sortOrder` (`0..4`, defaulting to `MAX + 1`), map Prisma `P2002` on `publicId` to `409 MEDIA_ALREADY_ATTACHED`, and persist `Media` with mapped RFC `mimeType` (`jpg`/`jpeg` to `image/jpeg`, `png` to `image/png`, `webp` to `image/webp`, `heic`/`heif` to `image/heic`), verified `format`, `bytes`, `width`, `height`, and `sortOrder`. If attach fails after browser upload, the client keeps the uploaded `publicId` to retry without re uploading.
- **AC-11**: `DELETE /api/media/:id` verifies ownership and active parent Entry and Quest (`404` otherwise), locks the parent `entry` row `FOR UPDATE` inside `$transaction()`, checks that removing this photo will not leave the Entry empty (no note, no confidence, no minutes, and zero remaining photos, returning `422 ENTRY_EMPTY` if it would), hard deletes the `Media` row, and calls Cloudinary destroy with `{ resource_type: "image", type: "authenticated", invalidate: true }` best effort after commit (logging a warning on failure without failing the HTTP response).
- **AC-12**: Permanently deleting a Quest (`DELETE /api/quests/:id/permanent`) collects all `media.publicId` values across **all** descendants (regardless of `quest.deletedAt`, `quest.deletedBatchId`, or `entry.deletedAt`) inside the database transaction before deleting the Quest row, and destroys those Cloudinary assets in chunks of 100 using `api.delete_resources(..., { resource_type: "image", type: "authenticated", invalidate: true })` best effort after commit (logging per chunk failures without throwing or holding database locks over network calls).
- **AC-13**: On the web app, `QuestDetailSheet` (desktop right `Sheet`, mobile bottom `Drawer`) adds a `Details` | `Entries` tab switch (using `keepMounted` on `Details` and swapping/hiding the `Save changes` footer on `Entries`) showing the Quest's lazy loaded Recharts confidence chart (`30d` / `90d` / `All` range toggle, built with shadcn chart tokens and `next/dynamic`, rendering an empty card at 0 points and a visible dot at 1 point), photo enabled Entry list with Load more pagination, and an `Add Entry` trigger. `EntryFormDialog` (desktop `Dialog`, mobile `Drawer`, `variant="liquid"`) supports local previews (with a graceful fallback tile for non Safari browsers that cannot decode `HEIC`), up to 5 photos with client side size check (`<= 10 MB`), pre save ordering controls for staged local files (no persisted photo reorder arrows in Phase 2), `Take photo` (`capture="environment"` on touch devices) plus `Choose from library` plus drag and drop on desktop, and upload on save. In edit mode, photo removals stage until Save and run in order: `upload new files -> PATCH fields -> attach new media -> delete removed media`, skipping completed steps on retry. `confidence` (1 to 5) and `minutes` controls appear on all Quest types and receive visual emphasis on `GROWTH` Quests.
- **AC-14**: `QuestsService.update` rejects future `doneOn` dates beyond today in `UserSettings.timezone` (`422 VALIDATION_ERROR`) to match `happenedOn`. The fast circle status toggle on `/quests` stays one tap to mark a Quest `DONE`, and both the circle toggle and the row menu Status submenu show a toast action to `Add proof`. The row menu and `QuestDetailSheet` offer `Mark as done with proof` (relabeled `Add proof` when already `DONE`), opening `EntryFormDialog` which chains `PATCH /api/quests/:id` (`status: "DONE"`, `doneOn`), skips `POST /api/quests/:id/entries` when all Entry fields and photos are empty, and skips re calling `PATCH` on retry if Entry creation fails.
- **AC-15**: `/timeline` is enabled in `AppSidebar` (referencing `APP_ROUTES.TIMELINE`) and built with the existing Quest `AppShell` and Liquid Glass system: left aligned single column day grouped journal (grouped using `me.settings.timezone` with `Africa/Lagos` fallback) inside a `LiquidCard`, compact filter bar (search, Quest, Category, Type, Photos only, date range; wrapping any `useSearchParams()` reader in `<Suspense>` for Next.js 16 `cacheComponents: true`), conditional confidence trend summary card when filtered to a Quest with confidence ratings, crisp rounded thumbnails rendered with `next/image` (`unoptimized` for private signed URLs), and a full screen `LiquidGlass` photo lightbox with keyboard navigation (`Escape`, `ArrowLeft`, `ArrowRight`), `Download` (via signed `fl_attachment` `downloadUrl`), and `Remove photo` (handling `422 ENTRY_EMPTY` clearly). Soft deleting or restoring a Quest invalidates `entryKeys.all`. `frontend/lib/api/client.ts` exposes a typed `ApiError` carrying `status`, `code`, and `retryAfter`. Automated backend Jest tests (mocking `StorageService`) and frontend Vitest + React Testing Library tests (installing `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, and `jsdom`) cover all primary paths, ownership (`404`), unverified (`403`), future date (`422`), empty invariant (`422 ENTRY_EMPTY`), path traversal `publicId` (`422`), max 5 photos (`409`), duplicate `publicId` / `P2002` (`409`), keyset pagination stability, rate limit (`429`), Cloudinary unavailable (`503`), chunked permanent Quest delete asset cleanup, and UI flows.

## Decision

**Chosen option**: Option 2: Official `cloudinary` SDK in a global `StorageService`, `authenticated` private signed delivery, atomic `mediaPublicIds` attach, Recharts via `next/dynamic`, and Liquid Glass Entry and Timeline UI

Add `Entry` and `Media` tables in PostgreSQL, isolate all Cloudinary calls inside `backend/src/lib/storage/storage.service.ts` with `type: "authenticated"` and signed delivery URLs (`f_auto,q_auto` for display plus `fl_attachment` for downloads), keep text Entries working even when Cloudinary is unset or down (`503 MEDIA_UNAVAILABLE`), expose keyset paginated `GET /api/timeline` and `GET /api/quests/:id/entries` plus unpaginated `GET /api/quests/:id/confidence`, and extend the existing Liquid Glass UI with a tabbed `QuestDetailSheet`, optional Mark as done proof sheet, photo lightbox, and `/timeline`.

**Implementation skills**: `cloudinary-devs/skills` (requested for install, `.agents/skills/`) · `shadcn` (`shadcn/ui`, requested for install, `.agents/skills/`) · `recharts` (`TerminalSkills/skills`, requested for install, `.agents/skills/`) · `frontend-design` (`.agents/skills/frontend-design/`) · `prisma-client-api` (`.agents/skills/prisma-client-api/`) · `prisma-cli` (`.agents/skills/prisma-cli/`) · `redis-connections` (`.agents/skills/redis-connections/`)

## Rationale

Reasoning and options: see [rationale.md](rationale.md).

## Feature design

**Data model sketch**:

New enum `EntrySource`: `MANUAL` | `AI_CAPTURE`.

| Model (`table`) | Key fields | Relationships & constraints |
|---|---|---|
| `Entry` (`entry`) | `id` UUID PK, `userId` String req, `questId` String req, `happenedOn` Date (`@db.Date`) req, `note` String null (max 5000), `confidence` Int null, `minutes` Int null, `source` `EntrySource` req default `MANUAL`, `deletedAt` DateTime null, `createdAt` DateTime req, `updatedAt` DateTime req | FK `userId -> user.id` (`onDelete: Cascade`), FK `questId -> quest.id` (`onDelete: Cascade`), `media Media[]`. SQL `CHECK (confidence IS NULL OR (confidence >= 1 AND confidence <= 5))`, `CHECK (minutes IS NULL OR (minutes >= 1 AND minutes <= 1440))`. Indexes: `(userId, deletedAt, happenedOn DESC, createdAt DESC, id DESC)`, `(questId, deletedAt, happenedOn DESC, createdAt DESC, id DESC)`. |
| `Media` (`media`) | `id` UUID PK, `userId` String req, `entryId` String req, `publicId` String req UNIQUE, `format` String req, `mimeType` String req, `bytes` Int req, `width` Int null, `height` Int null, `sortOrder` Int req default `0`, `createdAt` DateTime req | FK `userId -> user.id` (`onDelete: Cascade`), FK `entryId -> entry.id` (`onDelete: Cascade`). Indexes: `(entryId, sortOrder)`, `(userId)`. |

Back relations added in `schema.prisma`: `User.entries`, `User.media`, and `Quest.entries`.

**State transitions**:
- `Entry`: `active` (`deletedAt IS NULL`) -> `deleted` (`deletedAt` set via `DELETE /api/entries/:id`) -> `active` (`POST /api/entries/:id/restore`, blocked if parent Quest is deleted or missing) -> permanently removed (only via `Quest` permanent delete or account deletion cascade).
- `Media`: direct browser upload to Cloudinary (`authenticated`, `overwrite: false`, unattached) -> `attached` (row inserted in `media` after Admin API check outside `$transaction()`) -> `removed` (row hard deleted via `DELETE /api/media/:id` or parent cascade, Cloudinary asset destroyed with `type: "authenticated", invalidate: true` best effort after commit).
- `Quest` done proof flow: `ACTIVE` or `PAUSED` -> `DONE` (`PATCH /api/quests/:id`) optionally followed by creating an `Entry` with `happenedOn = doneOn` and attaching photos.

**API surface**:

All routes require a valid session cookie (`401`) and `VerifiedEmailGuard` (`403 EMAIL_NOT_VERIFIED`). All responses wrap in the existing `{ success: true, data }` envelope via `ResponseInterceptor`.

| Endpoint | Method (status) | Key inputs | Key outputs | Auth | Key errors |
|---|---|---|---|---|---|
| `/api/quests/:id/entries` | `GET` (`200`) | `id` UUID, `cursor?`, `limit?` (1..50, default 20) | `{ items: EntryDto[], nextCursor: string \| null }` | Session + verified | `401`, `403`, `404`, `422` |
| `/api/quests/:id/entries` | `POST` (`201`) | `id` UUID; body: `happenedOn?`, `note?`, `confidence?`, `minutes?`, `mediaPublicIds?` (max 5 unique) | `EntryDto` | Session + verified | `401`, `403`, `404`, `409`, `422`, `503` |
| `/api/quests/:id/confidence` | `GET` (`200`) | `id` UUID, `range?` (`30d` \| `90d` \| `all`, default `90d`) | `{ points, totalRated, averageConfidence, totalMinutes }` | Session + verified | `401`, `403`, `404`, `422` |
| `/api/entries/:id` | `PATCH` (`200`) | `id` UUID; body: `happenedOn?`, `note?`, `confidence?`, `minutes?` (strict) | `EntryDto` | Session + verified | `401`, `403`, `404`, `422` |
| `/api/entries/:id` | `DELETE` (`200`) | `id` UUID | `{ id, deletedAt }` | Session + verified | `401`, `403`, `404`, `422` |
| `/api/entries/:id/restore` | `POST` (`200`) | `id` UUID | `EntryDto` | Session + verified | `401`, `403`, `404`, `409`, `422` |
| `/api/timeline` | `GET` (`200`) | `cursor?`, `limit?` (1..50, default 20), `questId?`, `categoryId?`, `type?`, `hasPhotos?`, `from?`, `to?`, `search?` | `{ items: TimelineEntryDto[], nextCursor: string \| null }` | Session + verified | `401`, `403`, `422` |
| `/api/media/signature` | `POST` (`200`) | empty or `{}` (one signature per call, rate limited 20 per minute) | `{ uploadUrl, cloudName, apiKey, timestamp, signature, publicId, type, allowedFormats, overwrite, maxBytes }` | Session + verified | `401`, `403`, `429`, `503` |
| `/api/entries/:id/media` | `POST` (`201`) | `id` UUID; body: `{ publicId, sortOrder? }` (`0..4`) | `MediaDto` | Session + verified | `401`, `403`, `404`, `409`, `422`, `503` |
| `/api/media/:id` | `DELETE` (`200`) | `id` UUID | `{ id, deleted: true }` | Session + verified | `401`, `403`, `404`, `422` |

**DTO shapes**:
- `EntryDto`: `{ id, questId, happenedOn, note, confidence, minutes, source, media: MediaDto[], createdAt, updatedAt }` (`userId` and `deletedAt` omitted; dates ISO 8601, `happenedOn` as `YYYY-MM-DD`).
- `TimelineEntryDto`: `EntryDto` plus `{ quest: { id, title, type, status, category: { id, name, color } | null } }`.
- `MediaDto`: `{ id, entryId, format, mimeType, bytes, width, height, sortOrder, thumbnailUrl: string | null, fullUrl: string | null, downloadUrl: string | null, createdAt }` (`publicId` omitted from list/read DTOs; only returned by `POST /api/media/signature`).

**Canonical error codes**:

| HTTP | `error.code` | When |
|---|---|---|
| `401` | `UNAUTHORIZED` | Missing or invalid session cookie |
| `403` | `EMAIL_NOT_VERIFIED` | User email not verified |
| `404` | `NOT_FOUND` | Missing, foreign, or soft deleted Quest, Entry, or Media |
| `409` | `ENTRY_NOT_DELETED` | Calling `POST /api/entries/:id/restore` on an active Entry |
| `409` | `MEDIA_LIMIT_EXCEEDED` | Entry already has 5 attached photos |
| `409` | `MEDIA_ALREADY_ATTACHED` | `publicId` already exists in `media` table (including Prisma `P2002`) |
| `422` | `VALIDATION_ERROR` | Bad UUID, future date, `from > to`, invalid cursor, duplicate in `mediaPublicIds`, invalid `publicId` regex |
| `422` | `ENTRY_EMPTY` | Create, edit, or photo delete would leave an Entry with zero note, confidence, minutes, and photos |
| `422` | `MEDIA_NOT_FOUND` | Cloudinary Admin API returned 404 for `publicId` |
| `422` | `MEDIA_INVALID` | Wrong `resource_type`, wrong `type`, disallowed `format`, or `bytes > 10485760` |
| `429` | `RATE_LIMITED` | More than 20 `POST /api/media/signature` calls per user per 60 seconds (includes `Retry-After`) |
| `503` | `MEDIA_UNAVAILABLE` | Cloudinary env unset, timeout (5s), 429, or 5xx from Cloudinary |

**Cloudinary signing, metadata map, and delivery URLs**:
- Signed upload payload: `{ timestamp, public_id, type: "authenticated", allowed_formats: "jpg,jpeg,png,webp,heic", overwrite: false }`. Upload target: `https://api.cloudinary.com/v1_1/<cloudName>/image/upload`. `maxBytes` (`10485760`) is **not** signed; it is enforced client side before upload and server side after Admin API lookup.
- Allowed format to RFC `mimeType` map: `jpg` -> `image/jpeg`, `jpeg` -> `image/jpeg`, `png` -> `image/png`, `webp` -> `image/webp`, `heic` -> `image/heic`, `heif` -> `image/heic`.
- Signed delivery URLs (free tier compatible, private `authenticated` with CDN caching and automatic HEIC conversion; non expiring `s--...--` signatures until upgraded to paid `auth_token` add on):
  - `thumbnailUrl`: `type: "authenticated"`, `sign_url: true`, `secure: true`, `resource_type: "image"`, transforms `width: 480, height: 480, crop: "limit", fetch_format: "auto", quality: "auto"`.
  - `fullUrl`: same with `width: 1600, crop: "limit", fetch_format: "auto", quality: "auto"`.
  - `downloadUrl`: same with `flags: "attachment"` so cross origin downloads save cleanly instead of opening inline.
- Render with `next/image` `unoptimized` (avoids double transforming and keeps private images out of the Next.js image optimizer cache) and add `res.cloudinary.com` to `next.config.ts` `images.remotePatterns`.

**Value sourcing**:

| Action | Value produced / displayed | Source |
|---|---|---|
| Create Entry (`POST /api/quests/:id/entries`) | Default `happenedOn` | Today in `UserSettings.timezone` (fallback `Africa/Lagos` via existing `getTodayDateString`) |
| Create Entry / Update Entry / Update Quest `doneOn` | Max allowed date | Today in `UserSettings.timezone` (fallback `Africa/Lagos`) |
| Create Entry | `source` | Hardcoded `"MANUAL"` server side in Phase 2 |
| Create / Update / Delete Media | Empty Entry check (`ENTRY_EMPTY`) | Derived from normalized `note`, `confidence`, `minutes`, and attached `Media` count under `FOR UPDATE` row lock |
| Signature (`POST /api/media/signature`) | Upload `publicId` | `quest/${session.user.id}/${randomUUID()}` |
| Signature (`POST /api/media/signature`) | Rate limit counter | Shared Redis rate limiter helper with key `media:${session.user.id}` (auto prefixed `quest:rl:`) |
| Attach Media | `format`, `mimeType`, `bytes`, `width`, `height` | Cloudinary Admin API `api.resource(publicId, { resource_type: "image", type: "authenticated" })` (5s timeout) mapped via explicit format map |
| Attach Media | `sortOrder` | Input `sortOrder` (`0..4`) or array index on create, defaulting to `MAX + 1` |
| List / Timeline / Attach / Restore | `thumbnailUrl`, `fullUrl`, `downloadUrl` | Generated at read time by `StorageService` (or `null` if Cloudinary unset) |
| Timeline (`GET /api/timeline`) | Quest title, type, status, category chip | Joined from `quest` and `category` in the same Prisma query (zero N+1) |
| Timeline UI | `Today` / `Yesterday` group headers | `me.settings.timezone` (fallback `Africa/Lagos`) |
| Confidence chart (`GET /api/quests/:id/confidence`) | `points`, `totalRated`, `averageConfidence`, `totalMinutes` | Computed in service/SQL over range (`30d` = `[today - 29d, today]`, `90d` = `[today - 89d, today]`, `all`); `totalMinutes` sums all non deleted Entries in range; `averageConfidence` rounded to 1 decimal (`null` when 0 rated) |
| Mark as done sheet | Initial `doneOn` | Existing `quest.doneOn` or today in `me.settings.timezone` |

**Key invariants**:
- Every active `Entry` has at least one of: non empty `note`, `confidence`, `minutes`, or at least one `Media` row. Enforced under `FOR UPDATE` row lock on `PATCH /api/entries/:id` and `DELETE /api/media/:id`, and on `POST /api/quests/:id/entries`.
- `happenedOn` and `doneOn` are never later than today in `UserSettings.timezone` (fallback `Africa/Lagos`).
- Each `Entry` has at most `5` attached `Media` rows, enforced under `FOR UPDATE` row lock on `entry`.
- Every `Media.publicId` is globally unique (`P2002` -> `409 MEDIA_ALREADY_ATTACHED`) and matches `^quest/<userId>/[0-9a-f-]{36}$`.
- `Entry` queries always filter `deletedAt IS NULL` and `quest.deletedAt IS NULL`. Mutating soft deleted Entries returns `404`.
- No Cloudinary network call runs inside a database transaction (neither Admin API verify on attach nor destroy on delete).
- `DELETE /api/media/:id` and `QuestsService.permanentDelete` destroy Cloudinary assets with `type: "authenticated"` and `invalidate: true` (chunked at 100 IDs for `delete_resources`) best effort after commit.

**Security model**:
- Private single user ownership across every route: `userId` comes strictly from `session.user.id`. Foreign IDs always return `404`.
- `VerifiedEmailGuard` protects all new controllers (`403 EMAIL_NOT_VERIFIED`).
- `CLOUDINARY_API_SECRET` stays strictly on the backend inside `ConfigService` and `StorageService`.
- Strict regex on `publicId` blocks path traversal (`../`) between user folders; `overwrite: false` prevents replacing a verified photo with an unverified payload within the 1 hour signature window.
- MIME/format and size verification run server side against Cloudinary Admin API before any `Media` row is inserted.
- Shared Redis rate limiter protects `POST /api/media/signature` at 20 requests per minute per `session.user.id` (`429` with `Retry-After`).
- Never log `CLOUDINARY_API_SECRET`, upload signatures, signed delivery URLs, or raw `Entry.note` text.
- Private images use `unoptimized` on `next/image`.
- Compliance scope: personal user photos and journal notes (no regulated medical, payment, or multi tenant org data).

**Configuration required**:
- `CLOUDINARY_CLOUD_NAME`: Cloudinary cloud identifier (already in `backend/.env.local` and `backend/.env.example`; add Zod validation in `env.ts`)
- `CLOUDINARY_API_KEY`: Cloudinary API key (already in `backend/.env.local` and `backend/.env.example`)
- `CLOUDINARY_API_SECRET`: Cloudinary API secret, server only (already in `backend/.env.local` and `backend/.env.example`)

All three validate as an all or nothing group in `validateEnv()`: optional in `development` or `test` (with one warning logged in `StorageService` constructor), required in `production`.

**Frontend visual and interaction design (matching existing Quest Liquid Glass system)**:

*Design tokens and palette (reused verbatim from `frontend/app/globals.css`, zero new hardcoded hex colors)*:
- Canvas light: `--background` (`oklch(0.978 0.004 38)`) · dark: pure black (`oklch(0% 0 0)`)
- Primary accent: `--primary` (`oklch(63.442% 0.20231 38.2)` light, `oklch(61.938% 0.16388 44.49)` dark)
- Surface & Liquid Glass: `LiquidGlass` for floating header/sidebar, Entry modal/drawer, and photo lightbox chrome; `LiquidCard` for the `/timeline` journal feed and confidence chart summary; `bg-surface-field/85` for inputs and filter controls
- Typography: `Plus Jakarta Sans` (`font-heading`, `font-sans`) for titles and readable prose (`max-w-[70ch]` on note bodies), `Geist Mono` (`font-mono`, `tabular-nums`) for durations (`45m`), dates, and confidence values (`4/5`). Plain sentence case copy, no all caps eyebrows, no middle dot meta strings.
- Motion: Framer Motion with `[0.22, 1, 0.36, 1]` curve and `prefers-reduced-motion` already wrapped in `AppShell` (`MotionConfig reducedMotion="user"`). Restraint: photos and feed items stay crisp and still, reserving motion for tab switch indicator, sheet/drawer transitions, lightbox open/close, and Recharts line reveal.

*Page composition and wireframes*:

1. **`QuestDetailSheet` (desktop right `Sheet`, mobile bottom `Drawer`)** — adds `Details` | `Entries` tab bar (`keepMounted` on `Details`; `Save changes` footer shown only on `Details`):
```text
┌──────────────────────────────────────────────┐
│ Edit quest                      [3/7 done] X │
│ [ Details ]  [ Entries ]                     │
├──────────────────────────────────────────────┤
│ Confidence trend            [30d] [90d] [All]│
│ ╭──────────────────────────────────────────╮ │
│ │   ╭──╮      ╭──╮   avg 3.8/5 · 6h 20m    │ │
│ │ ──╯  ╰──────╯  ╰──  (Recharts area line) │ │
│ ╰──────────────────────────────────────────╯ │
│                                [+ Add Entry] │
│ Dec 28, 2026                 4/5   45 min    │
│ Practiced attention masks from scratch...    │
│ [img] [img]                                  │
│                                              │
│ [ Load more entries ]                        │
└──────────────────────────────────────────────┘
```

2. **`/timeline` page (inside existing `AppShell` floating sidebar and header; `useSearchParams()` wrapped in `<Suspense>` for `cacheComponents: true`)**:
```text
Timeline                                  [+ Log Entry]
Chronological proof across all your Quests.

[ Search notes... ] [ Quest v ] [ Category v ] [ Type v ] [ Photos ] [ Dates ]

(Only shown when filtered to a Quest with confidence ratings)
┌─ Confidence summary (LiquidCard) ─────────────────────────┐
│ ML Study   avg 3.9/5   12 rated   9h 10m    [30d][90d][All]│
│ Recharts line chart (empty state at 0, dot at 1)           │
└────────────────────────────────────────────────────────────┘

┌─ Journal feed (LiquidCard, max-w-3xl feel) ───────────────┐
│ Today, Dec 28                                              │
│   Fly in a plane          [Once] [Travel]   [•••]          │
│   Window seat above Lagos clouds on the morning hop.       │
│   [ photo ] [ photo ] [ photo ]                            │
│ ────────────────────────────────────────────────────────── │
│ Yesterday, Dec 27                                          │
│   Get great at ML         [Growth] [Learning]  4/5  60 min │
│   Built a tiny transformer decoder and debugged masking.   │
│                                                            │
│ [ Load more ]                                              │
└────────────────────────────────────────────────────────────┘
```

3. **Entry / Mark as done modal or drawer (`EntryFormDialog`)**:
- Reuses `Dialog` on desktop and `Drawer` on mobile with `variant="liquid"`.
- Fields: Quest picker (locked when opened from a Quest or Mark as done), `Date` (`happenedOn`, `max={today}` in `me.settings.timezone`), `Note` textarea, `Confidence` 1 to 5 interactive pill selector (clearable), `Minutes` numeric input (visually prominent on `GROWTH` Quests, still available on all types), and `Photos` section (up to 5 local previews with graceful icon + filename + "Converts on save" fallback tile for undecodable `HEIC` in non Safari browsers, client side `<= 10 MB` check, pre save reorder arrows for staged local files only, `Take photo` button with `capture="environment"` on touch devices, `Choose from library`, and drag and drop zone on desktop).
- Create submit order: upload staged files -> `POST /api/quests/:id/entries` with `mediaPublicIds` (keeping uploaded `publicId` values in state if create/attach fails so retry never re uploads).
- Edit submit order: stage removals until Save -> upload new files -> `PATCH /api/entries/:id` -> `POST /api/entries/:id/media` -> `DELETE /api/media/:id` (tracking completed steps so retry never repeats already succeeded calls).

4. **Photo lightbox (`MediaLightbox`)**:
- Built on `@base-ui/react` `Dialog` with a translucent dark `LiquidGlass` frame, crisp `next/image` (`unoptimized`), keyboard `ArrowLeft`/`ArrowRight`/`Escape`, photo counter (`2 of 4`), caption (Quest title + formatted `happenedOn`), `Download` (using signed `fl_attachment` `downloadUrl`), and `Remove photo` (displaying a clear message when `422 ENTRY_EMPTY` blocks removing the last content).

*Component inventory (existing vs new)*:
- **Reused**: `AppShell`, `AppSidebar` (flip `Timeline` `enabled: true` using `APP_ROUTES.TIMELINE`), `LiquidCard`, `LiquidGlass`, `Sheet`, `Drawer`, `Dialog`, `AlertDialog`, `Tabs`, `Select`, `Popover`, `Calendar`, `Badge`, `Button`, `Input`, `Textarea`, `Skeleton`, `Toast`, `Empty`.
- **Modified**: `frontend/lib/api/client.ts` (typed `ApiError` carrying `status`, `code`, `retryAfter`), `frontend/components/quests/quest-detail-sheet.tsx`, `frontend/components/quests/quests-workspace-view.tsx` (toast `Add proof` action on toggle and status submenu + invalidating `entryKeys.all` on Quest delete/restore), `frontend/components/quests/trash-workspace-view.tsx` (invalidate `entryKeys.all` on restore), `frontend/components/quests/quest-tree-row.tsx` (menu item `Mark as done with proof` / `Add proof`), `frontend/next.config.ts` (`images.remotePatterns` for `res.cloudinary.com`), `frontend/constants/routes.ts` (`APP_ROUTES.TIMELINE`), `frontend/constants/query-keys.ts` (`entryKeys`).
- **New**:
  - `frontend/components/ui/chart.tsx` (via `npx shadcn@latest add chart`)
  - `frontend/types/entry.types.ts`
  - `frontend/lib/api/entries.api.ts` and `frontend/lib/api/media.api.ts`
  - `frontend/hooks/entries/use-entries.ts` and `frontend/hooks/media/use-media.ts`
  - `frontend/components/entries/entry-form-dialog.tsx`
  - `frontend/components/entries/entry-card.tsx`
  - `frontend/components/entries/media-picker.tsx`
  - `frontend/components/entries/media-lightbox.tsx`
  - `frontend/components/entries/confidence-chart.tsx` (loaded via `next/dynamic`)
  - `frontend/components/entries/quest-entries-panel.tsx`
  - `frontend/components/entries/timeline-workspace-view.tsx`
  - `frontend/app/(app)/timeline/page.tsx`

*Asset strategy*: All photos in Phase 2 are real user uploads stored in private Cloudinary; empty states use crisp Lucide icons (`CameraIcon`, `CalendarDaysIcon`, `TrendingUpIcon`) matching `/quests`.

**Critical test scenarios**:
- Happy path: create a `ONCE` Quest, upload a photo from `EntryFormDialog`, save via `POST /api/quests/:id/entries` with `mediaPublicIds`, confirm it renders on both `QuestDetailSheet` `Entries` tab and `/timeline`, verifies **AC-4**, **AC-7**, **AC-9**, **AC-10**, **AC-13**, **AC-15**.
- Mark as done flow: click circle toggle or Status submenu (marks `DONE` immediately with toast `Add proof` action), and run `Mark as done with proof` chaining `PATCH` + optional `POST` Entry with photo (skipping `POST` when empty and skipping `PATCH` on retry), verifies **AC-14**.
- Confidence chart: add 25+ rated Entries plus unrated Entries with minutes on a `GROWTH` Quest, verify `GET /api/quests/:id/confidence?range=all` returns every rated point oldest first and sums `totalMinutes` across all Entries in range, verifies **AC-8**, **AC-13**.
- Pagination stability: create multiple Entries sharing the same `happenedOn` date, page through with `limit=2`, confirm zero duplicates and zero skipped rows, verifies **AC-7**.
- Failure case: Cloudinary unset or mocked down returns `503 MEDIA_UNAVAILABLE` on signature/attach while text Entry creation, reads (`null` URLs), and `DELETE /api/media/:id` still succeed, verifies **AC-2**.
- Failure case: future `happenedOn` or `doneOn` returns `422 VALIDATION_ERROR`; blank Entry, blank edit, or deleting last photo returns `422 ENTRY_EMPTY`; attaching a 6th photo returns `409 MEDIA_LIMIT_EXCEEDED`; concurrent deletes on last 2 photos cannot leave Entry empty, verifies **AC-4**, **AC-5**, **AC-10**, **AC-11**, **AC-14**.
- Auth/permission: user B cannot list, read, edit, delete, restore, or attach media to user A's Quest or Entry (`404`); path traversal or foreign `publicId` returns `422 VALIDATION_ERROR`; unverified user receives `403 EMAIL_NOT_VERIFIED`; duplicate `publicId` (`P2002`) returns `409 MEDIA_ALREADY_ATTACHED`, verifies **AC-3**, **AC-10**.
- Cleanup: permanent Quest delete destroys collected Cloudinary `publicId` values across all descendants (including trashed subtrees and soft deleted Entries) in chunks of 100 with `type: "authenticated"` and `invalidate: true` post commit without rolling back on Cloudinary failure, verifies **AC-12**.
- Rate limit: 21st call to `POST /api/media/signature` within 60 seconds returns `429` with `Retry-After`, verifies **AC-9**.
- Undo and Trash coupling: soft deleting an Entry hides it and Undo restores it; mutating a soft deleted Entry returns `404`; soft deleting a Quest hides its Entries from `/timeline` and restoring brings them back, verifies **AC-6**, **AC-7**.

## Build plan

Ordered for **Tracer Bullet** delivery (thin working end to end thread through DB, API, and web first, then thickening with photos, chart, Mark as done proof, and `/timeline`):

1. **Install dependencies, test runner, and validate Cloudinary env**: add `cloudinary` to `backend/`, `recharts` plus shadcn `chart` and Vitest (`vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`, `"test"` script) to `frontend/`, extend `backend/src/lib/env.ts` with all or nothing `CLOUDINARY_*` validation, and add `res.cloudinary.com` to `frontend/next.config.ts`, satisfies **AC-2**, **AC-13**, **AC-15**.
2. **Prisma 7 migration for `Entry` and `Media`**: add `EntrySource`, `Entry`, `Media`, back relations, composite indexes, unique `publicId`, and edit the `--create-only` SQL migration to include PostgreSQL `CHECK` constraints for `confidence` and `minutes`, then apply and regenerate client, satisfies **AC-1**.
3. **Shared rate limiter helper, global `StorageService`, and `MediaModule` signature**: extract/export the shared Redis rate limiter helper from `backend/src/lib/redis-secondary-storage.ts`, build `backend/src/lib/storage/storage.service.ts` (wrapping the official `cloudinary` SDK for signed upload params with `overwrite: false`, 5s Admin API verification, signed `authenticated` `f_auto,q_auto` display and `fl_attachment` download URLs, and chunked `invalidate: true` destroy, logging one startup warning when unconfigured), plus `POST /api/media/signature` (`200`, `20/min` on key `media:<userId>`), satisfies **AC-2**, **AC-3**, **AC-9**.
4. **Core `EntriesModule`, `Media` attach/delete, and future `doneOn` check**: implement `GET /api/quests/:id/entries` (keyset cursor with `::date` and `::timestamp(3)` casts), `POST /api/quests/:id/entries` (outside transaction Admin API verify + inside transaction `FOR UPDATE` insert), `PATCH /api/entries/:id` (`FOR UPDATE` `ENTRY_EMPTY`), `DELETE /api/entries/:id`, `POST /api/entries/:id/restore` (`200`), `POST /api/entries/:id/media` (`201`, `FOR UPDATE` max 5, `P2002` -> `409`), `DELETE /api/media/:id` (`FOR UPDATE` `ENTRY_EMPTY` + post commit destroy), `GET /api/quests/:id/confidence`, `GET /api/timeline` with full filters, and future `doneOn` validation in `QuestsService.update`, satisfies **AC-3**, **AC-4**, **AC-5**, **AC-6**, **AC-7**, **AC-8**, **AC-10**, **AC-11**, **AC-14**.
5. **Wire permanent Quest delete Cloudinary cleanup**: update `QuestsService.permanentDelete` to collect all subtree `media.publicId` values regardless of `deletedAt` inside the transaction and call `StorageService.destroyMany` (chunks of 100, `type: "authenticated"`, `invalidate: true`) best effort after commit, satisfies **AC-12**.
6. **Frontend API error type, schemas, query keys, and hooks**: extend `frontend/lib/api/client.ts` with typed `ApiError` (`status`, `code`, `retryAfter`), add `entryKeys` to `frontend/constants/query-keys.ts` and `APP_ROUTES.TIMELINE` to `frontend/constants/routes.ts`, add Zod schemas in `frontend/types/entry.types.ts`, `entries.api.ts`, `media.api.ts`, and TanStack Query hooks (including `entryKeys.all` invalidation on Quest delete/restore), satisfies **AC-4**, **AC-7**, **AC-8**, **AC-9**, **AC-10**, **AC-15**.
7. **Entry composer, media picker, lightbox, and `QuestDetailSheet` Entries tab**: build `MediaPicker` (local previews with `HEIC` fallback tile, max 5, `<= 10 MB` check, pre save reorder arrows, `capture="environment"` on touch, drag and drop on desktop), `EntryFormDialog` (create and staged edit upload ordering with step safe retry), `MediaLightbox` (`Download` via `downloadUrl`, `Remove photo` handling `422 ENTRY_EMPTY`), `ConfidenceChart` (Recharts via `next/dynamic`), and `Details` | `Entries` tabs (`keepMounted`, conditional footer) in `QuestDetailSheet`, satisfies **AC-13**.
8. **Optional Mark as done with proof flow**: add `Mark as done with proof` (`Add proof` when already `DONE`) to row menu and `QuestDetailSheet`, show the `Add proof` toast action on both circle toggle and Status submenu changes to `DONE`, reusing `EntryFormDialog` chained with `PATCH /api/quests/:id` (skipping empty Entry POST and skipping `PATCH` on retry), satisfies **AC-14**.
9. **`/timeline` page and sidebar activation**: enable `Timeline` in `AppSidebar` using `APP_ROUTES.TIMELINE`, build `TimelineWorkspaceView` (day grouped using `me.settings.timezone`, `LiquidCard` feed, filter bar wrapped in `<Suspense>`, conditional confidence summary chart, `Load more`, `next/image` `unoptimized`, empty/error/loading states), satisfies **AC-15**.
10. **Automated backend and frontend tests**: add Jest unit and e2e tests covering every canonical error code (`401`, `403`, `404`, `409`, `422`, `429`, `503`), concurrency `FOR UPDATE` safety, path traversal `publicId`, keyset cursor stability, unrated `totalMinutes`, and chunked post commit delete cleanup (mocking `StorageService`), plus Vitest + React Testing Library tests for `EntryFormDialog`, `MediaPicker`, pagination, and Mark as done flow, satisfies **AC-1** through **AC-15**.

## Consequences

**Positive**:
- Files bypass the NestJS API completely during upload and delivery, protecting Render free tier memory and bandwidth.
- Every image stays private behind `type: "authenticated"` signed URLs while benefiting from Cloudinary CDN caching and automatic `f_auto,q_auto` HEIC conversion.
- Running Cloudinary Admin API lookups outside `$transaction()` protects the Prisma connection pool and avoids 5 second transaction timeouts.
- Row locking (`FOR UPDATE`) on `PATCH`, `POST /media`, and `DELETE /media/:id` guarantees the non empty and max 5 photo invariants even under concurrent requests.
- Reusing existing `RedisService`, `VerifiedEmailGuard`, `ZodValidationPipe`, `LiquidGlass`, `LiquidCard`, `Sheet`/`Drawer`, and `Toast` keeps the codebase cohesive.

**Negative / tradeoffs**:
- Signed `authenticated` URLs on the Cloudinary free tier do not automatically expire after 15 minutes; anyone possessing a leaked signed URL can access that exact transformed image until the asset is destroyed or rotated.
- Every Entry creation with photos makes one Cloudinary Admin API lookup per photo, counting against Cloudinary's hourly Admin API quota.
- Abandoned uploads (uploaded directly to Cloudinary before closing the tab) stay in Cloudinary under `quest/<userId>/` until cleaned up manually or by a future background sweep.
- Permanent Quest delete destroys Cloudinary assets best effort post commit; a transient outage logs a warning and leaves an unreferenced asset.
- Adding `vitest` and testing dependencies introduces initial frontend test setup work.

**Neutral**:
- `backend/` remains on NestJS 11 CommonJS and Jest for Phase 2 to match existing code, even though `docs/roadmap.md` describes NestJS 12 ESM and `backend/AGENTS.md` mentions Vitest.
- `Entry.source` (`MANUAL`, `AI_CAPTURE`) is included now so Phase 5 quick capture needs no migration on `entry`.

## Follow-up

- [ ] Install the three Agent Skills you selected (run from the repo root, or ask when ready):
  - `npx skills add cloudinary-devs/skills -y`
  - `npx skills add shadcn/ui --skill shadcn -y`
  - `npx skills add TerminalSkills/skills --skill recharts -y`
- [ ] Optional Cloudinary MCP server setup: add the official `cloudinary/mcp-servers` server to your editor's MCP configuration with your `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` environment variables.
- [ ] Enroll Phase 2 in `docs/scope/scope.md` (offered after confirming this spec).
- [ ] Update `backend/AGENTS.md` (or a nested `backend/src/lib/storage/AGENTS.md`) via `/sync` once the Cloudinary skill is installed, and verify the exact `cloudinary` SDK options for `type: "authenticated"` signed `fl_attachment` URLs.
- [ ] If you later upgrade Cloudinary to a plan supporting `auth_token`, enable short lived expiring CDN URLs inside `StorageService` without changing any database table or API path.
- [ ] In Phase 3 (Ship it) or later, add a periodic orphan cleanup job for unattached files in `quest/` older than 24 hours if abandoned uploads accumulate.
