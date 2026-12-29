# 0003. Entries, private Cloudinary photos, timeline, and confidence chart (Rationale)

## Context

> ⚠️ Premise note: `docs/roadmap.md` describes NestJS 12 ESM and `backend/AGENTS.md` mentions Vitest and oxlint, while the real Phase 1 codebase runs NestJS 11 CommonJS (`@nestjs/common: ^11.0.1`), ESLint, and Jest (`ts-jest`). This spec matches the real codebase so Phase 2 stays small and consistent. The NestJS 12 upgrade remains deferred in `docs/scope/scope.md`.

Phase 1 gave Quest authentication, onboarding, manual Categories, and a nested Quest tree with soft delete, Undo, and Trash. Right now users can declare goals and toggle them `DONE`, but they cannot store dated proof of what happened (notes, confidence ratings, time spent, or photos from their phone). Phase 2 delivers the core journal loop described in `docs/roadmap.md`: "One place for everything you want to do, become or keep doing, with proof of what happened."

Several real constraints shape this decision:
- **Free tier hosting**: Render free tier API and Key Value plus Neon PostgreSQL mean image uploads and image downloads must skip the NestJS server whenever possible.
- **Privacy by default**: User photos (travel shots, study notes, personal milestones) must not live behind predictable public URLs.
- **Phone first capture**: iPhone users capture `HEIC` images natively, which many non Safari desktop browsers cannot display without server side format conversion.
- **Fast logging and graceful failure**: Saving a text or confidence Entry must take a few seconds and still succeed even if Cloudinary credentials are missing locally or Cloudinary has a temporary outage.
- **Existing visual language**: `frontend/` already uses a distinctive Liquid Glass design system (`globals.css`, `LiquidGlass`, `LiquidCard`, `Sheet`/`Drawer`, `Plus Jakarta Sans`, `Geist Mono`, warm off white light theme, pure black dark theme). Phase 2 must extend that exact system without adding competing styles or dragging blur performance down across photo heavy feeds.

## Options considered

### Option 1: Minimal hand written signing, minimal `Media` table, and proxied delivery

Use Node `crypto` HMAC SHA1 signing without adding the `cloudinary` SDK, keep only the minimal roadmap `Media` columns (`id`, `entryId`, `publicId`, `width`, `height`, `createdAt`), and proxy private image downloads through NestJS endpoints.

**Pros**:
- Zero new backend dependencies.
- Full control over every HTTP header returned on image downloads.

**Cons**:
- Proxying image bytes puts heavy memory, bandwidth, and latency load on Render free tier.
- Missing `userId`, `mimeType`, `bytes`, and `format` forces extra Cloudinary lookups or prevents verifying ownership and quotas in SQL.
- Hand maintaining Cloudinary signing and Admin API calls invites subtle signature bugs.

### Option 2: Official `cloudinary` SDK in a global `StorageService`, `authenticated` private signed delivery, atomic `mediaPublicIds` attach, Recharts via `next/dynamic`, and Liquid Glass Entry and Timeline UI

Install the official `cloudinary` Node SDK behind `backend/src/lib/storage/storage.service.ts` (matching `MailService`), upload directly from the browser as `type: "authenticated"` with server signed `quest/<userId>/<uuid>` IDs and `overwrite: false`, verify real metadata from Cloudinary outside `$transaction()` before saving enriched `Media` rows (up to 5 per Entry, locked in transaction), serve signed `authenticated` URLs with `f_auto,q_auto` (plus `fl_attachment` for downloads), expose keyset paginated `GET /api/timeline` and `GET /api/quests/:id/entries` plus unpaginated `GET /api/quests/:id/confidence`, and build the tabbed `QuestDetailSheet`, optional Mark as done proof sheet, lightbox, and `/timeline` using Recharts and existing Liquid Glass components.

**Pros**:
- Uploads and image delivery bypass the NestJS server while remaining private behind authenticated signed URLs.
- Automatic `f_auto,q_auto` makes iPhone `HEIC` photos render cleanly in every browser on Cloudinary's free tier.
- Atomic `mediaPublicIds` verification (with Admin API checks outside the DB transaction) prevents blank Entries, pool exhaustion, and spoofed file sizes or formats.
- Reuses `RedisService`, `VerifiedEmailGuard`, `ZodValidationPipe`, and every existing UI primitive.

**Cons**:
- Adds two runtime dependencies (`cloudinary` on backend, `recharts` on frontend), a frontend test runner (`vitest` + Testing Library), and one Admin API check per uploaded photo.
- Abandoned uploads (uploaded directly to Cloudinary before the user closes the tab) are not immediately deleted until a future cleanup job runs.
- Signed `authenticated` URLs on Cloudinary's free tier do not time expire without the paid `auth_token` add on.

### Option 3: Public unguessable UUID URLs with client side metadata trust

Upload photos with standard public delivery and trust the width, height, bytes, and format reported by the browser to save one Admin API call per photo.

**Pros**:
- Slightly faster Entry save and simpler Cloudinary configuration.
- URLs never expire in open tabs.

**Cons**:
- Violates the private delivery requirement in `docs/roadmap.md` and `backend/AGENTS.md` §8.
- A modified client can spoof file size, format, or mimeType in the database.

## Rationale

Option 2 best fits the real forces in Context. Free tier API hosting rules out proxying photo bytes through NestJS, while privacy by default rules out public UUID URLs. Uploading directly with `type: "authenticated"`, `overwrite: false`, and signed `f_auto,q_auto` delivery URLs (plus `fl_attachment` for downloads) solves privacy, bandwidth, and iPhone `HEIC` browser compatibility in one standard Cloudinary feature on the free tier.

Keeping `cloudinary` inside a single global `StorageService` mirrors how `MailService` wraps Resend: feature modules stay clean, tests mock one injectable boundary without network calls, and missing credentials degrade gracefully to `503 MEDIA_UNAVAILABLE` without breaking text Entries. Adding `userId`, `format`, `mimeType`, `bytes`, and `sortOrder` to `Media` allows fast ownership queries and predictable gallery ordering without extra API calls on read.

On the API side, keyset cursor pagination on `(happenedOn, createdAt, id)` prevents skipped or duplicated rows when users backdate Entries while scrolling, and separating `GET /api/quests/:id/confidence` ensures the Recharts trend line never silently drops older points because of pagination. Using `mediaPublicIds` directly in `POST /api/quests/:id/entries` satisfies the "at least one of note, photo, confidence, or minutes" invariant atomically from the first database write, eliminating awkward placeholder rows.

On the frontend, keeping the circle toggle on `/quests` as one tap `DONE` honors the "few seconds" product rule while still letting users add completion date, notes, and photos via `Mark as done with proof` or the toast action. Putting `Details` | `Entries` tabs inside the existing `QuestDetailSheet` (already responsive between desktop `Sheet` and mobile `Drawer`) avoids a redundant route hop while `/timeline` delivers the chronological cross Quest journal. Reserving `LiquidGlass` for floating chrome, modals, and the lightbox keeps photos sharp and scrolling smooth on phones.

## Inventory and assumptions verified during pre-flight

- `backend/.env.local` and `backend/.env.example` already contain `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`; `frontend/.env.local` contains none of them.
- `backend/src/lib/env.ts` currently validates database, Redis, Better Auth, Resend, and Google variables, and does not yet validate Cloudinary variables.
- `backend/src/modules/quests/quests.service.ts` `permanentDelete` currently runs `tx.quest.delete({ where: { id: target.id } })` without collecting media assets; Step 5 of the Build plan extends it cleanly.
- `frontend/components/common/app-sidebar.tsx` already includes a disabled `Timeline` nav item targeting `/timeline`, and `frontend/components/common/app-shell.tsx` already maps `timeline` to `"Timeline"` in breadcrumbs.
- `frontend/next.config.ts` does not yet declare `images.remotePatterns` for `res.cloudinary.com` and has `cacheComponents: true` enabled.
- `frontend/package.json` does not yet include a test runner (`vitest`, Testing Library) or `recharts`; `backend/package.json` does not yet include `cloudinary`.
- `backend/src/modules/quests/quests.service.ts` `update` does not yet reject future `doneOn` dates (Step 4 aligns it with `happenedOn`).
- `docs/scope/scope.md` currently tracks only Phase 1 features (`0001` and `0002`); Phase 2 is ready to be enrolled once this spec is confirmed.
