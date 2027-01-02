# Scope: Quest

One personal place for everything you want to do, become, or keep doing, with proof of what happened.

**Build approach:** Tracer Bullet (stand up a thin working slice through database, API, and web first, then thicken).
**Workflow:** Beta (`/check verify`, then `/test`). The project default level of rigor. `/architect` is the recommended first stop for a feature with a real decision, but skippable when you already know the build. Any feature can carry its own tag (such as `· GA`) to do more or less.

_These are recommendations to keep your build orderly, not requirements. Skip anything that does not fit: if you already know how to build a feature, use `/develop` and skip `/architect`. You decide when a feature is `done`._

## At a glance

| # | Feature | Phase | Status |
|---|---|---|---|
| 1 | Authentication and onboarding | Phase 1 | done |
| 2 | Quests, nested steps, and categories | Phase 1 | done |
| 3 | Entries, photos, timeline, and confidence chart | Phase 2 | done |

## Phase 1: Auth and Quests

### 1. Authentication and onboarding · done
Email and password plus Google OAuth authentication, email verification, password reset, resilient Redis session caching, health check, and one step onboarding (timezone and starter categories) across NestJS and Next.js.
**Done when:** a new user can sign up, verify their email, pick a timezone and starter categories in `/onboarding`, land on `/quests`, stay signed in across refreshes, reset their password, and optionally sign in with Google, while `GET /api/health` confirms PostgreSQL and Redis.
- [x] Design it (spec): `/architect authentication`
- [x] Build it: `/develop authentication`
   - [x] Backend foundation, Prisma 7 migration (`pgvector`, auth, settings, categories), Redis, env validation, and `GET /api/health` (AC-1, AC-2)
   - [x] Better Auth in NestJS 11, Express 5 proxy spike, Redis fallback and purge, rate limits, Google OAuth, and `MailService` (AC-3, AC-5, AC-6, AC-7, AC-8, AC-9)
   - [x] Account and onboarding endpoints: `GET /api/me`, `POST /api/me/onboarding`, `PATCH /api/me/settings`, and `ZodValidationPipe` (AC-2, AC-10, AC-11)
   - [x] Next.js same origin `/api/*` proxy, auth/API client plumbing, TanStack Query hooks, and `proxy.ts` four state routing (AC-4, AC-5, AC-12)
   - [x] Diagonal glass `AuthStage` UI, secondary auth screens, `/onboarding`, protected `/quests` landing, and automated tests (AC-1..13)
- [ ] Verify it: `/check verify authentication` _(API checks passed and review blocker/majors fixed; browser UI checks blocked earlier without Chrome remote debugging)_
- [ ] Test it: `/test authentication` _(backend unit tests passing; HTTP E2E and frontend tests optional follow up)_
Spec [0001](../specs/0001-authentication/index.md) · code in `backend/src/`, `frontend/`

### 2. Quests, nested steps, and categories · done
Quest CRUD, unlimited nested Steps, advisory locked move and reorder, batch soft delete with Undo and Trash (Restore and Delete forever), manual Categories, and a drag and drop tree view with side sheet editing and filtering.
**Done when:** you can build a three level tree of Quests and Steps, edit details and categories, reorder or move safely without cycles, delete and restore or permanently delete items, and see the tree and its expansion state survive a browser refresh.
- [x] Design it (spec): `/architect quests and categories`
- [x] Build it: `/develop quests and categories`
   - [x] Prisma 7 `Quest` migration and shared `VerifiedEmailGuard` (AC-1, AC-2)
   - [x] `CategoriesModule` and core `QuestsModule` CRUD with validation and timezone `doneOn` (AC-2, AC-3, AC-4, AC-9)
   - [x] Tree mutations: advisory locked `move`, `deletedBatchId` soft delete, `trash`, `restore`, and `permanent` delete (AC-5, AC-6, AC-7, AC-8)
   - [x] `/quests` tree view, quick inline create, detail side sheet, filter bar, and Manage Categories dialog (AC-4, AC-9, AC-10, AC-11)
   - [x] `@dnd-kit/core` drag and drop, Move dialog, Undo toast, Trash UI, and backend plus frontend tests (AC-1..14)
- [ ] Verify it: `/check verify quests and categories` _(API and PostgreSQL integration checks passed and review blocker/majors fixed; browser UI checks blocked earlier without Chrome remote debugging)_
- [ ] Test it: `/test quests and categories` _(backend unit and PostgreSQL integration tests passing; HTTP E2E and frontend tests optional follow up)_
Spec [0002](../specs/0002-quests-and-categories/index.md) · code in `backend/src/`, `frontend/`

## Phase 2: Entries and photos

### 3. Entries, photos, timeline, and confidence chart · done
Dated Entry CRUD with backdating, confidence (1 to 5), time spent, private Cloudinary signed uploads (`type: "authenticated"`, up to 5 photos per Entry), keyset paginated `/timeline` journal, per Quest confidence trend chart, and optional Mark as done with proof flow.
**Done when:** you can record your first flight with a picture from your phone, browse it on `/timeline`, and track confidence over time on a Quest.
- [x] Design it (spec): `/architect entries and photos`
- [x] Build it: `/develop entries and photos`
   - [x] Dependencies, Vitest frontend setup, Cloudinary env validation, and Prisma 7 `Entry` plus `Media` migration (AC-1, AC-2)
   - [x] Global `StorageService`, shared Redis rate limiter, and `POST /api/media/signature` (AC-2, AC-3, AC-9)
   - [x] `EntriesModule`, media attach and delete, `GET /api/timeline`, `GET /api/quests/:id/confidence`, future `doneOn` check, and permanent Quest delete cleanup (AC-3..8, AC-10..12, AC-14)
   - [x] Frontend `ApiError`, hooks, `EntryFormDialog`, `MediaPicker`, `MediaLightbox`, `ConfidenceChart`, tabbed `QuestDetailSheet`, and Mark as done with proof (AC-13, AC-14)
   - [x] `/timeline` workspace page, sidebar link, and backend plus frontend tests (AC-1..15)
- [ ] Verify it: `/check verify entries and photos` _(API, schema, unit, and frontend checks passed and review findings fixed; browser UI checks and rerun of new concurrency/HTTP e2e tests optional follow up)_
- [x] Test it: `/test entries and photos`
Spec [0003](../specs/0003-entries-and-media/index.md) · code in `backend/src/`, `frontend/`

## Deferred
Items noted from spec 0001 for later phases (run `/scope` when ready to enroll the rest of the roadmap).
- **Account deletion and data export**: `DELETE /api/me` and `GET /api/export` · from spec 0001 (Phase 8)
- **NestJS 12 ESM upgrade**: evaluate upgrading `backend/` from NestJS 11 after Phase 1 · from spec 0001

## Legend

- **Next step** = the first unticked box.
- **Status** `planned` → `in-progress` → `done`, plus `existing` and `dropped`.
- **Atomic build tasks** stay in each spec's `## Build plan`; the scope carries only the milestone rollup.
