# 0001. Rationale: Authentication and onboarding with Better Auth

This file records the context, options considered, and reasoning behind [index.md](index.md). Builders read `index.md`; humans and future design reviews read this file.

## Context

Quest is a private, personal tracker for goals, steps, and dated entries. It replaces an earlier Habit & Goal Tracker and starts with two fresh apps in one folder (no monorepo workspace config): a NestJS 11 API in `backend/` and a Next.js 16 App Router app in `frontend/`. PostgreSQL (with `pgvector`) and Redis are already running locally on Docker with URLs in `backend/.env.local`.

Three forces shaped this decision:
1. **Different product shape from TeamOS**: The existing reference doc (`docs/authentication-architecture.md`) comes from a multi tenant B2B system with organizations, members, invitations, RBAC, and WebSockets. Quest is single owner and private by default, so carrying over multi tenant machinery would add unused tables, headers (`x-org-id`), and complexity.
2. **Real repo state vs roadmap notes**: The roadmap planned NestJS 12 ESM and same origin `/api/*` rewrites, while the scaffolded `backend/package.json` currently runs NestJS 11 (`^11.0.1`) with Express 5, `@types/node@^24.0.0`, and `tsconfig.json` `module: "nodenext"` without `"type": "module"` (local Node is `v26.4.0`). On the frontend, `frontend/package.json` already ships `shadcn@^4.24.1` on `@base-ui/react`, `lucide-react`, and `next.config.ts` flags `cacheComponents: true` and `partialPrefetching: true`. Also, `frontend/AGENTS.md` section 11 still describes an in memory access token plus refresh cookie, while Better Auth uses HttpOnly session cookies natively.
3. **Smooth local workflow with production strength**: The app needs real email and password auth, Google OAuth, email verification, password reset, and a one step onboarding flow (timezone and starter categories) right away, while staying runnable locally even before Resend keys or Google OAuth credentials are provisioned.

## Options considered

### Option 1: Copy the TeamOS authentication setup directly

Replicate the TeamOS architecture closely: NestJS direct cross port API (`NEXT_PUBLIC_API_URL` on `:3000` from `:3001`), `/api/v1/*` prefix, CORS with `credentials: true`, PostgreSQL only sessions, and client side `SessionGuard` fallback for cross origin deployments.

**Pros**:
- Matches the exact pattern documented in `docs/authentication-architecture.md`.
- No proxy rewrite hop between Next.js and NestJS.

**Cons**:
- Cross origin cookie setups require `SameSite=None; Secure; Partitioned` in production and break server side checks in `proxy.ts` when frontend and backend hostnames differ.
- Uses `/api/v1/*` instead of Quest's `/api/*` roadmap routes and leaves the running Redis container unused for auth sessions and rate limiting.

### Option 2: Better Auth in NestJS 11 with same origin proxy, PostgreSQL source of truth, and resilient Redis secondary storage

Keep NestJS 11, mount Better Auth at `/api/auth/*`, persist durable rows in PostgreSQL with Prisma 7 (`@prisma/adapter-pg`), store active session cache and rate limits in Redis (`ioredis`) with graceful PostgreSQL fallback, expose `/api/*` domain routes, and rewrite `/api/*` through Next.js 16 so cookies stay same origin.

**Pros**:
- Simplest cookie and CSRF model (`HttpOnly`, `SameSite=Lax`, same origin) and `proxy.ts` works uniformly locally and in production.
- Puts the running Docker Redis instance to immediate use for fast session lookup and rate limiting without making Redis a single point of failure.
- Avoids upgrading NestJS right before building the first feature and matches the roadmap `/api/*` paths.

**Cons**:
- Adds one extra proxy hop through Next.js for every browser `/api/*` request, and requires configuring Express `trust proxy` plus `ipAddressHeaders` so rate limits read real client IPs.
- Requires writing a small Redis secondary storage wrapper (short TTL, PostgreSQL read fallback, reconnect purge after failed deletes) so temporary Redis outages degrade cleanly without resurrecting revoked sessions.
- Staying on NestJS 11 CJS with `tsconfig.json` `nodenext` carries an early ESM import compatibility check with Prisma 7, Better Auth, and `ts-jest`.

### Option 3: Upgrade to NestJS 12 ESM first and host auth inside Next.js directly

Upgrade `backend/` to NestJS 12 ESM before writing code, or move Better Auth route handlers into Next.js App Router API routes sharing the same Prisma database.

**Pros**:
- Upgrading now aligns `backend/` with the roadmap text on day one.
- Hosting Better Auth in Next.js avoids `@thallesp/nestjs-better-auth` integration quirks like `bodyParser: false`.

**Cons**:
- Splits backend ownership across two runtimes (Next.js and NestJS) when NestJS is explicitly a core learning goal for Quest.
- Upgrading NestJS to 12 ESM adds migration churn before any vertical slice of Quest runs.

## Rationale

Option 2 fits Quest's exact constraints best. Because the user runs Docker PostgreSQL and Redis locally and wants one clear backend boundary in NestJS (without splitting auth into Next.js), embedding Better Auth inside the existing NestJS 11 app keeps all database, email, Redis, and auth ownership in one place while avoiding an unnecessary NestJS 12 upgrade detour.

Routing browser requests through Next.js `/api/*` rewrites fixes the hardest operational problem documented in TeamOS: cross origin cookies breaking `proxy.ts` redirects and requiring `SameSite=None; Partitioned` workarounds in production. Using the public web origin as `BETTER_AUTH_URL` makes both cookie scope and Google OAuth callback URLs clean and predictable across environments.

Finally, pairing Redis `secondaryStorage` with `storeSessionInDatabase: true` and a PostgreSQL fallback satisfies both speed and reliability. PostgreSQL remains the durable source of truth for sessions, users, settings, and categories, so a short Redis restart logs a warning instead of locking everyone out. Adding dev fallbacks for Resend and Google OAuth lets Phase 1 progress immediately and keeps the app testable end to end before external credentials are ready.

## Key decisions settled during design

- **Email verification required before app entry**: Matches TeamOS and ensures verified email addresses before Google auto linking or future reminder emails (Phase 6).
- **One step interactive onboarding**: Users confirm their browser detected timezone and toggle or add starter categories (default 7 on). Saved in one atomic idempotent transaction (`POST /api/me/onboarding`) with `User.onboarded = true`.
- **Open public registration with clear duplicate email errors**: Prioritizes personal app usability over strict anti enumeration messaging.
- **Minimal account surface in Phase 1**: `GET /api/me` and `PATCH /api/me/settings` ship now; `DELETE /api/me` and `GET /api/export` wait for Phase 8 per the roadmap.
- **Enable `pgvector` in the first migration**: Local Docker Postgres already includes `pgvector`, so validating the extension now prevents surprises in Phase 7.
- **Resend `MailService` with console fallback**: Ready for production email delivery while avoiding friction locally when `RESEND_API_KEY` is unset; sign up succeeds even if Resend throws so users do not end up with half created accounts.
- **Transparent diagonal glass auth UI**: Follows the engineer's visual direction directly (`AuthStage` with no card box, top switch, animated diagonal glass sliding from left for Sign In and right for Sign Up, light and dark mode, `frontend-design` conventions).
