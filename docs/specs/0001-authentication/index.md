# 0001. Authentication and onboarding with Better Auth

**Date**: 2026-12-27
**Status**: In Progress

## Summary

This spec defines authentication, session handling, email verification, password reset, Google OAuth, and one step onboarding for Quest. It uses Better Auth inside NestJS 11, PostgreSQL (with Prisma 7 and `pgvector`) as the durable store, Redis (`ioredis`) for fast session caching and rate limits, and a Next.js 16 same origin `/api/*` proxy so cookies stay simple. New users verify their email, pick a timezone and starter categories in one screen, and land on `/quests`.

## Requirements

**User stories**:
- As a new user, I want to register with email and password or Google, verify my email, and choose my timezone and starter categories so that my personal Quest space is ready right away.
- As a returning user, I want to sign in, stay signed in for 7 days across browser refreshes, reset a forgotten password safely, and manage my timezone and AI toggle so that my data stays private and accurate.
- As a developer running Quest locally, I want a health endpoint and safe fallbacks when Redis, Resend, or Google credentials are unavailable so that local work stays smooth.

**Acceptance criteria**:
- **AC-1**: `GET /api/health` is exempt from session auth and rate limiting, returns HTTP `200` with `{ status: "ok", postgres: "up", redis: "up" }` when both respond within 2000ms, and HTTP `503` with `status: "error"` without leaking credentials or stack traces when either fails.
- **AC-2**: The initial Prisma 7 migration runs cleanly on local PostgreSQL, enables `pgvector` (`CREATE EXTENSION IF NOT EXISTS vector;`), and creates `user`, `session`, `account`, `verification`, `user_settings`, and `category` with `onDelete: Cascade` on every `userId` foreign key plus a SQL managed case insensitive unique index on `("userId", LOWER("name"))` for `category`.
- **AC-3**: A visitor can sign up with name, email, and password (`POST /api/auth/sign-up/email`), receives a clear error if the email already exists, is signed in immediately (`autoSignIn: true`, `requireEmailVerification: false`) with a verification email triggered (or link logged to the server console when `RESEND_API_KEY` is unset), and succeeds even if Resend throws (the error is logged server side so the user can retry via the resend button).
- **AC-4**: An authenticated user with `emailVerified: false` is blocked from `/onboarding` and `/quests` and routed to `/verify-email`, can resend the verification email (60 second client cooldown, also accepts an email input when unauthenticated), and after visiting `/verify-email?token=...` (which calls `authClient.verifyEmail`) is verified, signed in automatically (`autoSignInAfterVerification: true`), and routed to `/onboarding`.
- **AC-5**: A user can sign in with email and password (`POST /api/auth/sign-in/email`), receives a 7 day rolling HttpOnly session cookie (`expiresIn: 604800`, `updateAge: 86400`, `cookieCache` disabled) over the same origin `/api/*` proxy, and can sign out (`POST /api/auth/sign-out`) clearing the cookie and revoking both Redis and PostgreSQL sessions immediately.
- **AC-6**: A user can request a password reset via `/forgot-password` (returns generic success for unknown emails, logs and surfaces an error if Resend fails) and complete it via `/reset-password?token=...` (1 hour TTL, `revokeSessionsOnPasswordReset: true`, redirects to `/sign-in`, leaves `emailVerified` unchanged).
- **AC-7**: When `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are both set, a user can sign in with Google OAuth; verified matching emails link automatically, unverified matching emails route to `/sign-in?error=...` with a clear message, and `?next=` survives the round trip safely. When both variables are unset in development, the API boots with a warning log and `/sign-in` hides the Google button using `GET /api/config/auth`; partial credential pairs fail env validation.
- **AC-8**: Sessions are cached in Redis secondary storage with a short 300 second TTL and persisted to PostgreSQL (`storeSessionInDatabase: true`). Redis uses fail fast timeouts and disables offline queueing; if Redis is temporarily unreachable, reads fall back to PostgreSQL with a throttled warning log, and any failed Redis delete marks a reconnect purge so revoked sessions never resurrect.
- **AC-9**: Public auth routes enforce Redis backed rate limits (enabled in dev and prod with a documented test override), with an explicit per route table and a bounded in memory fallback when Redis is down returning HTTP `429` and `Retry-After`.
- **AC-10**: A verified user with `onboarded: false` is routed to `/onboarding`, sees their browser timezone prefilled (fallback `Africa/Lagos`) and all 7 starter categories toggled on, can toggle categories (1 to 30 total, trimmed 1 to 40 chars, `#RRGGBB` hex) or add custom names, and submits `POST /api/me/onboarding`. The backend validates via a custom `ZodValidationPipe` returning `422`, deduplicates names case insensitively keeping the first entry, upserts `UserSettings`, inserts selected `Category` rows without duplicates, and sets `User.onboarded = true` in one idempotent Prisma transaction (retrying when already onboarded returns HTTP `200` with current state), then routes to `/quests`.
- **AC-11**: An authenticated, verified, onboarded user can read their profile, settings, and created `categories` via `GET /api/me` and update `timezone` or `aiEnabled` via `PATCH /api/me/settings`; unauthenticated calls to any protected `/api/*` endpoint return HTTP `401`.
- **AC-12**: Next.js `proxy.ts` enforces the four state routing machine (`unauthenticated`, `unverified`, `not onboarded`, `ready`) using same origin cookies, excludes `/api/*` and static assets via `config.matcher`, sends signed in ready users on `/` to `/quests`, fails open to client `SessionGuard` on proxy timeout or `5xx`, and sanitizes `?next=` against open redirects; client auth mutations `await` TanStack Query session cache invalidation before redirecting.
- **AC-13**: `/sign-in` and `/sign-up` render a transparent centered container (no card background) with a top switch that updates the URL between `/sign-in` and `/sign-up` while preserving `?next=`, an animated diagonal glass backdrop (Sign In from the leftmost side, Sign Up from the rightmost side, honoring `prefers-reduced-motion`), light and dark mode support, existing Base UI shadcn primitives, and a minimal protected `/quests` landing page showing the user's name, email, timezone, category chips, and sign out action.

## Decision

**Chosen option**: Option 2: Better Auth in NestJS 11 with same origin Next.js proxy, PostgreSQL source of truth, and resilient Redis secondary storage

Mount Better Auth at `/api/auth/*` inside the existing NestJS 11 backend with a global `AuthGuard`, persist users and sessions in PostgreSQL through Prisma 7 (`@prisma/adapter-pg`), mirror active sessions and rate limits in Redis (`ioredis`) with a PostgreSQL fallback when Redis is down, send verification and reset links through a Resend `MailService` (with console fallback when `RESEND_API_KEY` is absent), and proxy all browser `/api/*` traffic through Next.js 16 so cookies stay same origin.

**Implementation skills**: `better-auth-best-practices` (`better-auth/skills`, `.agents/skills/better-auth-best-practices/`) · `create-auth` (`better-auth/skills`, `.agents/skills/create-auth/`) · `frontend-design` (`anthropics/skills`, `.agents/skills/frontend-design/`) · `prisma-orm-setup` (`prisma/skills`, `.agents/skills/prisma-orm-setup/`) · `prisma-client-api` (`prisma/skills`, `.agents/skills/prisma-client-api/`) · `prisma-driver-adapter-implementation` (`prisma/skills`, `.agents/skills/prisma-driver-adapter-implementation/`) · `prisma-cli` (`prisma/skills`, `.agents/skills/prisma-cli/`) · `resend` (`resend/resend-skills`, `.agents/skills/resend/`) · `email-best-practices` (`resend/resend-skills`, `.agents/skills/email-best-practices/`) · `redis-connections` (`redis/agent-skills`, `.agents/skills/redis-connections/`) · `redis-core` (`redis/agent-skills`, `.agents/skills/redis-core/`)

## Rationale

Reasoning and options: see [rationale.md](rationale.md).

## Feature design

**Data model sketch**:

| Entity (Table) | Primary Key | Fields and Nullability | Foreign Keys and Cardinality | Indexes and Constraints |
| :--- | :--- | :--- | :--- | :--- |
| `User` (`user`) | `id` (`String`) | `name` (`String`), `email` (`String`), `emailVerified` (`Boolean`, default `false`), `image` (`String?`), `onboarded` (`Boolean`, default `false`), `createdAt` (`DateTime`), `updatedAt` (`DateTime`) | 1 to N `Session`, 1 to N `Account`, 1 to 1 `UserSettings`, 1 to N `Category` | Unique `email`; `onboarded` exposed via Better Auth `user.additionalFields` |
| `Session` (`session`) | `id` (`String`) | `token` (`String`), `expiresAt` (`DateTime`), `ipAddress` (`String?`), `userAgent` (`String?`), `userId` (`String`), `createdAt` (`DateTime`), `updatedAt` (`DateTime`) | N to 1 `User` (`onDelete: Cascade`) | Unique `token`; index on `userId` |
| `Account` (`account`) | `id` (`String`) | `accountId` (`String`), `providerId` (`String`), `userId` (`String`), `accessToken` (`String?`), `refreshToken` (`String?`), `idToken` (`String?`), `accessTokenExpiresAt` (`DateTime?`), `refreshTokenExpiresAt` (`DateTime?`), `scope` (`String?`), `password` (`String?`), `createdAt` (`DateTime`), `updatedAt` (`DateTime`) | N to 1 `User` (`onDelete: Cascade`) | Index on `userId` |
| `Verification` (`verification`) | `id` (`String`) | `identifier` (`String`), `value` (`String`), `expiresAt` (`DateTime`), `createdAt` (`DateTime`), `updatedAt` (`DateTime`) | None | Index on `identifier` |
| `UserSettings` (`user_settings`) | `userId` (`String`) | `timezone` (`String`, default `"Africa/Lagos"`), `aiEnabled` (`Boolean`, default `true`), `updatedAt` (`DateTime`) | 1 to 1 `User` (`onDelete: Cascade`) | Primary key is `userId` |
| `Category` (`category`) | `id` (`String`, UUID) | `userId` (`String`), `name` (`String`), `color` (`String`), `createdAt` (`DateTime`) | N to 1 `User` (`onDelete: Cascade`) | Expression unique index `category_user_lower_name_key` on `("userId", LOWER("name"))` added in SQL migration |

- Prisma 7 config uses `prisma.config.ts` loading `.env.local` then `.env` via `dotenv`, generator `provider = "prisma-client"` outputting to `../src/generated/prisma`, and `PrismaService` connecting through `@prisma/adapter-pg`.
- Primary keys on `user`, `session`, `account`, and `verification` use Better Auth default string IDs; `UserSettings.updatedAt` uses `@updatedAt`; `category.id` uses UUID.
- The first migration SQL opens with `CREATE EXTENSION IF NOT EXISTS vector;` and appends the SQL managed expression unique index `category_user_lower_name_key` on `("userId", LOWER("name"))`. Keep this index SQL managed and confirm `prisma migrate status` reports no drift on subsequent migrations.
- `user.additionalFields.onboarded` is configured with `{ type: "boolean", defaultValue: false, required: false, input: false }` so clients can never set `onboarded` directly via Better Auth routes.
- Redis stores Better Auth `secondaryStorage` keys (active session cache with a 300 second TTL and rate limit counters) using `REDIS_URL`. Better Auth is configured with `session.storeSessionInDatabase: true` and `session.cookieCache: { enabled: false }` so PostgreSQL keeps durable session rows and revocations take effect immediately.
- `ioredis` uses fail fast options: `enableOfflineQueue: false`, `commandTimeout: 500`, `connectTimeout: 1000`, `maxRetriesPerRequest: 1`. Warning logs are throttled to at most once per 60 seconds. If a Redis `del` fails during sign out or password reset, `RedisSecondaryStorage` sets a dirty flag and flushes the Better Auth session key prefix on reconnect (or bumps a key namespace epoch) so revoked sessions never resurrect.

**State transitions**:

User account routing state machine (enforced in `proxy.ts` with `config.matcher` excluding `/api/*`, `/_next/static/*`, `/_next/image/*`, `/favicon.ico`, and static assets, plus client `SessionGuard` fallback after auth mutations and on proxy timeout/`5xx`):

```
unauthenticated
  ├─ allowed: /, /sign-in, /sign-up, /verify-email, /forgot-password, /reset-password
  └─ blocked routes (/onboarding, /quests, ...) -> /sign-in?next=<sanitizedPath>

authenticated & emailVerified === false
  ├─ allowed: /verify-email, /reset-password, /forgot-password
  └─ all other auth or app routes (including /) -> /verify-email

authenticated & emailVerified === true & onboarded === false
  ├─ allowed: /onboarding
  └─ auth or app routes (including /) -> /onboarding

authenticated & emailVerified === true & onboarded === true
  ├─ allowed: /quests (and future app routes)
  └─ /, /sign-in, /sign-up, /verify-email, /onboarding -> /quests
```

**API surface**:

Prefix is `/api` (no `/v1`). Better Auth handles `/api/auth/*` directly, and NestJS handles the custom endpoints below.

| Endpoint | Method | Key inputs | Key outputs | Auth | Key errors |
|---|---|---|---|---|---|
| `/api/auth/*` | GET, POST | Better Auth payloads (`sign-up/email`, `sign-in/email`, `sign-in/social`, `sign-out`, `get-session`, `verify-email`, `send-verification-email`, `request-password-reset`, `reset-password`) | Session cookie + JSON payload | Public / session per Better Auth route | `401` invalid creds, `403` origin or unverified, `422` duplicate email (`USER_ALREADY_EXISTS`), `429` rate limited |
| `/api/config/auth` | GET | None | `{ googleEnabled: boolean }` | `@Public()` | None |
| `/api/health` | GET | None | `{ status: "ok" \| "error", postgres: "up" \| "down", redis: "up" \| "down" }` | `@Public()` | `503` if Postgres or Redis ping fails |
| `/api/me` | GET | Session cookie | `{ user: { id, name, email, emailVerified, image, onboarded }, settings: { timezone, aiEnabled }, categories: { id, name, color }[], starterCategories?: { name, color }[] }` | Session (`AuthGuard`) | `401` unauthenticated |
| `/api/me/onboarding` | POST | `{ timezone: string, categories: { name: string, color?: string }[] }` (1 to 30 items, trimmed name 1 to 40 chars, optional `#RRGGBB` color) | `{ user: { onboarded: true }, settings: { timezone, aiEnabled }, categories: { id, name, color }[] }` (`200` on initial or idempotent retry) | Session (verified email required) | `401` unauthenticated, `403` email unverified, `422` invalid timezone or categories |
| `/api/me/settings` | PATCH | `{ timezone?: string, aiEnabled?: boolean }` | `{ timezone: string, aiEnabled: boolean }` | Session (verified email required) | `401` unauthenticated, `403` email unverified, `422` invalid timezone |

Notes on API conventions:
- Custom NestJS request bodies validate through a shared `ZodValidationPipe` returning HTTP `422` with `{ code: "VALIDATION_ERROR", message, issues }`.
- `@Public()` denotes a public route (aliased directly to `@AllowAnonymous()` from `@thallesp/nestjs-better-auth`, or whichever decorator name the pinned `2.x` release exports).
- `GET /api/me` returns `settings` defaults (`{ timezone: "Africa/Lagos", aiEnabled: true }`) and `categories` (empty array before onboarding) even when `emailVerified` is `false` so the frontend shell always has a consistent shape.
- Confirm the pinned `better-auth` version's password reset request path (`POST /api/auth/request-password-reset` on newer `1.x` releases, not `/forget-password`).

**Value sourcing**:

| Action | Value produced / displayed | Source |
|---|---|---|
| Sign up verification link | `${FRONTEND_URL}/verify-email?token=<token>` | `FRONTEND_URL` env var + token generated by Better Auth |
| Password reset link | `${FRONTEND_URL}/reset-password?token=<token>` | `FRONTEND_URL` env var + token generated by Better Auth (1 hour TTL) |
| Google OAuth button visibility | `googleEnabled` boolean on `/sign-in` and `/sign-up` | `GET /api/config/auth`, derived from presence of both `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` env vars |
| Google OAuth callback URL | `${BETTER_AUTH_URL}/api/auth/callback/google` | `BETTER_AUTH_URL` env var (set to the public web origin so cookies match the browser) |
| Post sign in redirect target | Target path after sign in or onboarding | Sanitized `?next=` query param via `safe-next.ts`; falls back to `/quests` |
| Onboarding timezone default | Initial timezone value in form | Browser `Intl.DateTimeFormat().resolvedOptions().timeZone`, validated on the backend via `Intl.DateTimeFormat(undefined, { timeZone })` inside try/catch (handles `"UTC"` and aliases that `Intl.supportedValuesOf` omits); fallback `"Africa/Lagos"` |
| Starter categories list | Default 7 names and hex colors | Shared backend constant `STARTER_CATEGORIES`: Travel (`#0EA5E9`), Career (`#6366F1`), Learning (`#8B5CF6`), Health (`#10B981`), Money (`#F59E0B`), Fun (`#EC4899`), Personal (`#64748B`), returned in `GET /api/me` when `user.onboarded === false` |
| `UserSettings` values on `GET /api/me` | `{ timezone, aiEnabled }` | `user_settings` DB row; defaults `{ timezone: "Africa/Lagos", aiEnabled: true }` if row does not yet exist |
| Created `categories` on `/quests` | Category chips shown on `/quests` | `categories` array returned by `GET /api/me` queried from the `category` table filtered by `session.user.id` |
| New custom category color during onboarding | `color` string stored on `category` | Validated `#RRGGBB` input if supplied; otherwise cycles the 7 hex colors in `STARTER_CATEGORIES` by index |
| Redis down fallback signal | Warning log and DB read path | Caught `ioredis` error inside `RedisSecondaryStorage` wrapper (warning logged at most once per 60 seconds, reads bypass Redis directly to PostgreSQL without returning a false logout miss, failed deletes schedule a reconnect purge) |
| `GET /api/health` statuses | `postgres` and `redis` up/down status | Live `SELECT 1` via Prisma and `PING` via `ioredis`, each bounded to a 2000ms timeout |
| `emailVerified` / `onboarded` in `proxy.ts` | Routing decision before HTML renders | Response of `GET ${API_INTERNAL_URL}/api/auth/get-session` forwarding the browser `cookie` header (fails open to client `SessionGuard` on timeout or `5xx`) |
| Google OAuth error banner and post auth redirect | Banner message and return path after OAuth | `errorCallbackURL` pointing to `/sign-in?error=...`, with `?next=` persisted briefly in `sessionStorage` (validated through `safe-next.ts`) or passed via `callbackURL` |

**Key invariants**:
- Every NestJS route requires a valid Better Auth session unless explicitly decorated with `@Public()` (`@AllowAnonymous()`).
- `NestFactory.create(AppModule, { bodyParser: false })` stays enabled, and JSON/urlencoded parsing is reattached only for non Better Auth routes so `req.body` is populated on `POST /api/me/onboarding` and `PATCH /api/me/settings`.
- Better Auth email settings stay locked to `emailAndPassword.requireEmailVerification: false`, `emailAndPassword.autoSignIn: true`, `emailVerification.sendOnSignUp: true`, and `emailVerification.autoSignInAfterVerification: true` so the four state routing machine works cleanly.
- `user.additionalFields.onboarded` has `input: false` so clients cannot self promote to onboarded.
- `User.onboarded` becomes `true` only inside the atomic `POST /api/me/onboarding` Prisma transaction after `UserSettings` and selected `Category` rows succeed. Calling `POST /api/me/onboarding` when already onboarded returns HTTP `200` with the user's existing settings and categories (no overwrite, no error).
- `Category.name` is trimmed (1 to 40 chars), deduplicated case insensitively inside the onboarding request keeping the first entry, bounded to 1 to 30 categories, and guaranteed unique per user ignoring case via the SQL expression unique index.
- All user owned tables (`session`, `account`, `user_settings`, `category`) cascade delete when the `user` row is deleted.
- Sign up `name` is trimmed (1 to 80 chars). Passwords are 8 to 128 characters with no arbitrary character class rules (Better Auth default hashing).
- Verification tokens expire after 24 hours (`expiresIn: 86400`); password reset tokens expire after 1 hour (`resetPasswordTokenExpiresIn: 3600`); completing a password reset revokes all active sessions (`revokeSessionsOnPasswordReset: true`), leaves `emailVerified` unchanged, and redirects to `/sign-in`.
- `safe-next.ts` allows only single leading slash relative paths (rejects `//`, schemes like `javascript:` or `https:`, and backslashes).
- TanStack Query auth mutations `await queryClient.invalidateQueries({ queryKey: authKeys.session() })` inside `onSuccess` before the caller triggers `router.replace(...)`.
- Frontend Axios client uses `baseURL: "/api"` with `withCredentials: true` and does not auto redirect on `401` when already on an auth page (prevents redirect loops on bad credentials).

**Security model**:
- **Scope**: Single owner personal data (`User`, `UserSettings`, `Category`). No multi tenant orgs, roles, or public user profiles in v1. Every authenticated query filters strictly by `session.user.id`.
- **Cookies and transport**: Better Auth issues `HttpOnly`, `SameSite=Lax`, `Path=/` cookies (no `Domain` attribute) over the same origin Next.js `/api/*` rewrite proxy. `session.expiresIn: 604800` (7 days), `session.updateAge: 86400` (1 day rolling), `session.cookieCache: { enabled: false }` (immediate revocation), and `useSecureCookies: process.env.NODE_ENV === "production"`. Never store session tokens in `localStorage`, `sessionStorage`, or Zustand.
- **Proxy IP forwarding**: Configure Express `trust proxy` and Better Auth `advanced.ipAddress.ipAddressHeaders` so rate limits read forwarded client IPs instead of collapsing every user behind `127.0.0.1` via the Next.js rewrite.
- **CSRF and origin check**: Better Auth `trustedOrigins` lists allowed public web origins (`FRONTEND_URL` / `BETTER_AUTH_TRUSTED_ORIGINS`). Origin checking and CSRF protection stay enabled.
- **Account linking**: `account.accountLinking` allows Google OAuth to link automatically to an existing credential account sharing the same email when the email is verified (`trustedProviders: ["google"]`). Unverified matching emails are rejected and routed to `/sign-in?error=email_not_verified_link` with an actionable message.
- **Password reset enumeration and mail errors**: `/forgot-password` returns a generic success message whether or not the email exists. On sign up, a Resend send failure logs the error and lets sign up succeed (users retry on `/verify-email`); on password reset, a Resend send failure logs the error and returns an error response because there is no separate retry gate.
- **Rate limiting**: Better Auth built in `rateLimit` is enabled in dev and prod (with an explicit env override for `NODE_ENV === "test"` so E2E runs from `127.0.0.1` do not trip limits), backed by Redis `secondaryStorage` with a bounded in memory Map fallback (TTL cleanup, max 10,000 keys, `Retry-After` header) when Redis is down:
  - `/sign-in/email`: 10 requests per 60 seconds
  - `/sign-up/email`: 5 requests per 60 seconds
  - `/send-verification-email`: 3 requests per 60 seconds (plus 60 second UI resend cooldown)
  - `/request-password-reset`: 3 requests per 60 seconds
  - Default across other `/api/auth/*` routes: 60 requests per 60 seconds
  - `GET /api/health` is exempt from rate limiting.
- **Secrets and logging**: Never log passwords, session tokens, reset tokens, verification tokens (outside local dev console fallback when `NODE_ENV !== "production"` and `RESEND_API_KEY` is unset), or database/Redis URLs.
- **Compliance**: Handles personal data (email, name, OAuth profile image). Standard encryption in transit (HTTPS in production), password hashing, and minimal data collection apply. Full account deletion (`DELETE /api/me`) and data export (`GET /api/export`) are scheduled for Phase 8 (or earlier if external users onboard).

**UI design specification** (per engineer brief and `frontend-design` skill):
- **Auth stage (`/sign-in` and `/sign-up`)**: One shared client `AuthStage` component. Transparent centered container with no opaque card box, just crisp accessible form elements. A top segmented switch toggles between Sign In and Sign Up and updates the URL (`/sign-in` and `/sign-up`) while preserving `?next=`. The full viewport background carries a diagonal frosted glass plane that animates smoothly when switching: Sign In rests/enters from the leftmost side, Sign Up rests/enters from the rightmost side. Framer Motion handles transitions (`150` to `300ms` snappy response, plus diagonal plane shift) and respects `prefers-reduced-motion`.
- **Theme support**: Full light and dark mode using Tailwind theme tokens (no hardcoded hex values in components) and `next-themes` toggle accessible from the auth stage corner and app header.
- **Secondary screens**: `/verify-email` (calls `authClient.verifyEmail` on `?token=`, handles invalid/expired tokens, shows 60 second cooldown resend button with email input if signed out), `/forgot-password`, `/reset-password`, and `/onboarding` reuse the quiet diagonal glass backdrop and transparent centered layout. `/onboarding` shows timezone search/select (prefilled from browser) and toggleable starter category chips plus an inline input to add custom category names.
- **Form rules**: React Hook Form + Zod validation, existing Base UI shadcn primitives (`frontend/package.json` already ships `@base-ui/react`, `shadcn@^4.24.1`, and `lucide-react@^1.96.0`; do not install conflicting `@radix-ui/*` packages), Sonner toast feedback, Lucide React icons sized via `className`, visible focus rings, and clear actionable error messages.
- **Post auth landing**: Minimal protected `/quests` placeholder page showing the signed in user's name, email, active timezone, category chips from `GET /api/me`, and a Sign Out button. Wrap auth dependent trees in `<Suspense>` and disable prefetching on auth transition links to stay compatible with `cacheComponents: true` and `partialPrefetching: true` in `frontend/next.config.ts`.

**Configuration required**:

Backend (`backend/.env.local` for local dev, environment secrets in production):
- `DATABASE_URL`: PostgreSQL connection string (already in `backend/.env.local`, Docker Postgres with `pgvector`)
- `REDIS_URL`: Redis connection string (already in `backend/.env.local`, Docker Redis)
- `BETTER_AUTH_SECRET`: Random secret, minimum 32 characters (required in all environments)
- `BETTER_AUTH_URL`: Public web origin used by Better Auth for cookies and OAuth callbacks (e.g. `http://localhost:3001`)
- `BETTER_AUTH_TRUSTED_ORIGINS`: Comma separated allowed origins (e.g. `http://localhost:3001,http://localhost:3000`)
- `FRONTEND_URL`: Public web URL used in verification and reset links (e.g. `http://localhost:3001`)
- `RESEND_API_KEY`: Optional in development (triggers console link fallback if unset); required in production for real email delivery. Reject partial pairs (`RESEND_API_KEY` set without `EMAIL_FROM`).
- `EMAIL_FROM`: Sender address for Resend (e.g. `Quest <noreply@yourdomain.com>`), paired with `RESEND_API_KEY`.
- `GOOGLE_CLIENT_ID`: Optional in development (logs warning and disables Google button if unset); required in production. Reject partial pairs (`GOOGLE_CLIENT_ID` set without `GOOGLE_CLIENT_SECRET`, or vice versa).
- `GOOGLE_CLIENT_SECRET`: Optional in development; required in production, paired with `GOOGLE_CLIENT_ID`.
- `AUTH_RATE_LIMIT_ENABLED`: Optional boolean override (default `true`; allows higher threshold or override during `NODE_ENV === "test"` E2E runs).
- `PORT`: NestJS listen port (default `3000`)
- `NODE_ENV`: `development` or `production` (controls `Secure` cookies and strict env checks)

Frontend (`frontend/.env.local`):
- `API_INTERNAL_URL`: Server side rewrite target for `/api/:path*` in `next.config.ts` and `proxy.ts` (default `http://localhost:3000`)

**Critical test scenarios**:
- Happy path (email flow): sign up, read console/mocked verification link, verify email, auto sign in, land on `/onboarding`, customize categories and timezone, submit `POST /api/me/onboarding`, land on `/quests`, refresh browser and stay signed in, verifies **AC-2**, **AC-3**, **AC-4**, **AC-5**, **AC-10**, **AC-11**, **AC-12**, **AC-13**
- Happy path (password reset): request reset on `/forgot-password`, submit new password on `/reset-password?token=...`, confirm old session cookies are revoked and new password signs in, verifies **AC-6**
- Happy path (Google OAuth & auto link): sign in with Google using an email matching an existing verified credential account and confirm account linking succeeds without duplicate users; confirm with missing Google env vars in dev that API boots and `/sign-in` hides the Google button, verifies **AC-7**
- Failure case (Redis down): simulate Redis connection failure during sign in and `GET /api/me`; confirm auth falls back to PostgreSQL with a warning log and `GET /api/health` returns `503` reporting `redis: "down"`, verifies **AC-1**, **AC-8**
- Failure case (Resend error & duplicate email): duplicate sign up shows clear error; Resend failure during sign up logs error without failing user creation and allows resend on `/verify-email`, verifies **AC-3**, **AC-4**
- Failure case (rate limit & invalid onboarding input): exceeding auth rate limit returns `429`; invalid timezone or duplicate case insensitive category names return `422` or deduplicate cleanly inside the transaction; retrying `POST /api/me/onboarding` is idempotent, verifies **AC-2**, **AC-9**, **AC-10**
- Auth and security: unauthenticated `GET /api/me` returns `401`; unverified user hitting `POST /api/me/onboarding` or `PATCH /api/me/settings` returns `403`; `?next=https://evil.com` or `?next=//evil.com` is sanitized to `/quests`, verifies **AC-4**, **AC-11**, **AC-12**

## Build plan

Delivery approach assumed: **Tracer Bullet** (no approach is recorded yet in `AGENTS.md` or `docs/scope/`). Stand up one thin working slice from database through Better Auth to the web sign in page first, then layer verification, Google OAuth, Redis resilience, onboarding, settings, and UI polish.

1. **Backend foundation, env validation, Prisma 7, Redis, health check, and module spike**: Install pinned `prisma@7`, `@prisma/client@7`, `@prisma/adapter-pg`, `pg`, `dotenv`, `ioredis`, `@nestjs/config`, and `zod`. Verify `tsconfig.json` `module: "nodenext"` (no `"type": "module"`) works smoothly with Prisma 7 output, `ts-jest`, and Zod v4. Load `.env.local` then `.env` with Zod validation rejecting partial credential pairs (Google and Resend optional in dev, required in prod). Configure `prisma.config.ts`, `PrismaService`, fail fast `RedisService`, and rate limit exempt `@Public() GET /api/health` (2000ms timeouts). Run the initial migration with `CREATE EXTENSION IF NOT EXISTS vector;`, Better Auth tables, `user_settings`, `category`, and the SQL managed case insensitive unique index on `category`, then confirm `prisma migrate status`. Satisfies **AC-1**, **AC-2**.
2. **Better Auth core, Express 5 proxy spike, and NestJS integration**: Install `better-auth` and `@thallesp/nestjs-better-auth@^2.8.1`. Spike Express 5 route matching (no double `/api/api/auth/*`), `bodyParser: false` with JSON parsing restored for custom routes, `trust proxy` plus `ipAddressHeaders`, and Google OAuth `302`/`Set-Cookie` forwarding through Next.js rewrites. Create `src/lib/auth.ts` with `prismaAdapter`, `user.additionalFields.onboarded` (`input: false`), 7 day rolling sessions (`expiresIn: 604800`, `updateAge: 86400`, `cookieCache` disabled, `storeSessionInDatabase: true`), `RedisSecondaryStorage` wrapper (300s TTL, PostgreSQL read fallback, throttled 60s warning log, reconnect purge on failed delete), explicit per route Redis backed rate limiting with bounded in memory fallback, password reset (1 hour TTL, revokes all sessions, leaves `emailVerified` unchanged), email verification (`requireEmailVerification: false`, `autoSignIn: true`, `sendOnSignUp: true`, `autoSignInAfterVerification: true`, 24 hour TTL), and optional Google OAuth with verified email auto linking. Update `main.ts`, mount `AuthModule.forRoot({ auth })` in `AppModule`, and add `@Public() GET /api/config/auth`. Satisfies **AC-3**, **AC-5**, **AC-6**, **AC-7**, **AC-8**, **AC-9**, **AC-11**.
3. **MailService with Resend and dev console fallback**: Install `resend`, build `MailService` sending verification and password reset HTML emails (logging clickable links when `RESEND_API_KEY` is unset in dev; swallowing and logging send errors on sign up so users can retry on `/verify-email`, and returning an error on password reset). Wire it into `auth.ts`. Satisfies **AC-3**, **AC-4**, **AC-6**.
4. **Account and onboarding endpoints (`MeModule`)**: Add `ZodValidationPipe` (`422` structured errors), `STARTER_CATEGORIES` constant (7 names and hex colors), `GET /api/me` (includes `categories`, `settings` defaults, and `starterCategories` when not onboarded), `POST /api/me/onboarding` (atomic idempotent Prisma transaction validating timezone with `Intl.DateTimeFormat` try/catch and 1 to 30 categories, case insensitive dedupe keeping first, `200` on already onboarded retry, enforcing verified email), and `PATCH /api/me/settings` (upsert `UserSettings`, enforcing verified email). Write unit and integration tests for duplicate handling, `401`/`403`/`422`, and idempotency. Satisfies **AC-2**, **AC-10**, **AC-11**.
5. **Frontend plumbing, same origin proxy, and `proxy.ts`**: Configure `/api/:path*` rewrite in `frontend/next.config.ts` using `API_INTERNAL_URL`. Install missing packages (`better-auth`, `@tanstack/react-query`, `axios`, `react-hook-form`, `zod`, `@hookform/resolvers`, `framer-motion`, `next-themes`, `sonner`) while reusing existing `@base-ui/react`, `shadcn`, and `lucide-react`. Create `lib/auth/auth-client.ts`, `lib/auth/safe-next.ts`, `lib/api/client.ts` (`baseURL: "/api"`, no `401` redirect loop on auth pages), `lib/api/auth.api.ts`, `lib/api/me.api.ts`, `constants/routes.ts`, `constants/query-keys.ts`, `hooks/auth/*`, `providers/query-provider.tsx`, `providers/theme-provider.tsx`, and `proxy.ts` (`config.matcher` exclusions, `/` redirect when ready, fail open to `SessionGuard` on timeout/`5xx`). Satisfies **AC-4**, **AC-5**, **AC-12**.
6. **Animated diagonal glass auth UI, secondary pages, and `/quests` landing**: Build `AuthStage` using `frontend-design` guidance and existing Base UI shadcn primitives (transparent centered modal container with no background box, top switch updating URL between `/sign-in` and `/sign-up` while preserving `?next=`, animated diagonal glass backdrop from left for Sign In and right for Sign Up, `prefers-reduced-motion`, dark and light mode, Google button gated by `GET /api/config/auth`, `<Suspense>` boundaries for `cacheComponents: true`). Build `/sign-in`, `/sign-up`, `/verify-email` (`authClient.verifyEmail`, invalid/expired token state, 60s resend cooldown with email input when signed out), `/forgot-password`, `/reset-password`, `/onboarding` (prefilled timezone + toggleable/custom categories), and minimal protected `/quests` page showing user info, category chips, and Sign Out. Verify with `next build` and `next start`. Satisfies **AC-3**, **AC-4**, **AC-5**, **AC-6**, **AC-7**, **AC-10**, **AC-13**.
7. **Automated tests and full verification**: Add backend tests (`health`, `me`, `onboarding` idempotency, Redis fallback plus reconnect purge on failed delete, unauthenticated `401`, unverified `403`, rate limit `429` with `Retry-After`, password reset revocation, partial env failure) and frontend Vitest + Playwright tests covering `safe-next`, `AuthStage` switching and URL sync, full sign up to `/quests` journey, error states, and lint/typecheck/build checks on both apps. Satisfies **AC-1** through **AC-13**.

## Consequences

**Positive**:
- Same origin `/api/*` proxying eliminates cross site cookie fragility and lets `proxy.ts` enforce auth redirects on the server before protected pages render.
- Redis `secondaryStorage` speeds up session lookups and rate limiting while PostgreSQL fallback keeps auth working during short Redis outages.
- Staying on NestJS 11 unblocks Phase 1 immediately with zero upgrade detour.
- Dev fallbacks for Resend and Google credentials let you build and test every auth flow locally before configuring external accounts.
- One atomic `POST /api/me/onboarding` transaction avoids half finished account states.

**Negative / tradeoffs**:
- Every browser `/api/*` call takes one extra local hop through the Next.js server rewrite.
- Because `backend/` stays on NestJS 11 for now, upgrading to NestJS 12 ESM remains future work.
- Keeping `storeSessionInDatabase: true` alongside Redis writes session records to both stores on creation and refresh.
- Running a transparent auth UI over an animated diagonal glass plane requires careful contrast testing in both light and dark modes so form labels and errors stay easy to read.

**Neutral**:
- `frontend/AGENTS.md` section 11 currently describes an in memory access token plus refresh cookie flow; this spec adopts Better Auth HttpOnly session cookies instead and flags that doc for update.
- `GET /api/health` is included here ahead of Phase 0 cleanup so Docker Postgres and Redis readiness are verified immediately.
- Account deletion (`DELETE /api/me`) and data export (`GET /api/export`) remain deferred to Phase 8 per the roadmap.

## Follow-up

- [ ] Update `frontend/AGENTS.md` section 11 so it reflects Better Auth HttpOnly cookie sessions instead of an in memory access token in `store/auth.store.ts`.
- [ ] Populate `backend/AGENTS.md` (currently empty) with NestJS 11, Prisma 7 (`prisma.config.ts` and `@prisma/adapter-pg`), Better Auth, `ioredis`, and Resend conventions, and add pointers to the newly installed skills (`prisma-*`, `resend`, `email-best-practices`, `redis-*`, `better-auth-best-practices`, `create-auth`).
- [ ] Add a root `AGENTS.md` pointer list for `backend/AGENTS.md`, `frontend/AGENTS.md`, and project wide skills (including `frontend-design`).
- [ ] Connect the Resend hosted MCP server (`https://mcp.resend.com/mcp`) in your MCP client settings via OAuth if you want the agent to inspect Resend domains and test emails directly.
- [ ] Review security risk notices printed by the `skills` CLI for newly installed packages (`prisma/skills`, `resend/resend-skills`, `redis/agent-skills`) before using them with elevated permissions.
- [ ] When ready to test Google OAuth locally, create a Google Cloud OAuth 2.0 client with authorized redirect URI `http://localhost:3001/api/auth/callback/google` and add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to `backend/.env.local`.
- [ ] Verify `@thallesp/nestjs-better-auth` exact compatibility with NestJS 11 and `better-auth` versions during build task 2 (note: roadmap mentions `^2.8.1` for NestJS 12 and security fixes; verify the latest `2.x` release on npm before installing).
- [ ] Revisit `docs/roadmap.md` NestJS 12 ESM note later, and decide whether to upgrade after Phase 1 or keep NestJS 11 through version 1.
- [ ] Check whether Next.js `proxy.ts` interacts cleanly with `cacheComponents: true` in `frontend/next.config.ts` when verifying authenticated redirects.
