# Verify: authentication · spec 0001 · updated 2026-12-27
_Steps derived from spec 0001 acceptance criteria and Value sourcing table. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual
- [ ] Open `http://localhost:3001/sign-in` in light and dark mode → transparent centered container (no card background box), top switch moves smoothly between `/sign-in` and `/sign-up` preserving `?next=`, diagonal glass plane animates left for Sign In and right for Sign Up, reduced motion respected → AC-13
- [ ] With `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` unset in dev, open `/sign-in` → `GET /api/config/auth` returns `{ googleEnabled: false }` and the Google button stays hidden → AC-7
- [ ] Submit `/sign-up` with a new email, then retry with the same email → first sign up creates account, sets session cookie, routes to `/verify-email`, and logs verification link `${FRONTEND_URL}/verify-email?token=...` in API console; duplicate email returns a clear `422` error → AC-3
- [ ] While signed in and unverified, visit `/onboarding` and `/quests` → redirected to `/verify-email`; test Resend button enforces 60 second cooldown; sign out and confirm `/verify-email` shows an email input for unauthenticated resend → AC-4, AC-12
- [ ] Open the logged `/verify-email?token=...` link → verifies email, auto signs in, and routes to `/onboarding`; open an invalid token → shows expired/invalid state with resend button → AC-4
- [ ] On `/onboarding`, confirm browser timezone is prefilled (fallback `Africa/Lagos`), all 7 starter categories (`Travel`, `Career`, `Learning`, `Health`, `Money`, `Fun`, `Personal`) are toggled on, toggle some off, add a custom category (confirm duplicate case insensitive name does not duplicate and missing color cycles starter palette), submit → lands on `/quests` showing name, email, active timezone, and created category chips → AC-10, AC-13
- [ ] Refresh `/quests`, then visit `/` and `/sign-in` while signed in and onboarded → stays signed in and routes to `/quests` → AC-5, AC-12
- [ ] Visit `/sign-in?next=https://evil.com` or `?next=//evil.com` and sign in → sanitized to `/quests` → AC-12
- [ ] Click `Sign out` on `/quests` → cookie cleared, session revoked in Redis and PostgreSQL, visiting `/quests` redirects to `/sign-in?next=%2Fquests` → AC-5, AC-12
- [ ] Submit `/forgot-password` for an unknown email and for a real email → generic success shown for both; open the logged `/reset-password?token=...` link, save a new password → redirects to `/sign-in`, old session cookies are revoked, `emailVerified` is unchanged, and new password signs in → AC-6
- [ ] When Google OAuth env vars are configured, sign in with Google using a verified matching email → links automatically without duplicate users; test an unverified matching email → routes to `/sign-in?error=...` with actionable banner and safe `?next=` preserved → AC-7

## Commands
- [ ] `curl -i http://localhost:3000/api/health` → `200` with `{ "status": "ok", "postgres": "up", "redis": "up" }`; stop Redis temporarily → `503` with `status: "error"`, `redis: "down"`, no leaked credentials or stack traces → AC-1, AC-8
- [ ] While Redis is stopped, sign in and call `GET /api/me` through `http://localhost:3001/api/*` → succeeds via PostgreSQL fallback with throttled warning log; restart Redis after a failed delete/logout → revoked session does not resurrect (epoch rotated) → AC-8
- [ ] Send >5 rapid `POST /api/auth/sign-up/email` or >10 `POST /api/auth/sign-in/email` requests in 60s → returns `429` with `Retry-After` (both with Redis up and with Redis down using in memory fallback) → AC-9
- [ ] `cd backend && npx prisma migrate status` → `Database schema is up to date!`, `vector` extension active, and unique index `category_user_lower_name_key` present on `("userId", LOWER("name"))` → AC-2
- [ ] Call `GET /api/me` without cookie → `401`; call `POST /api/me/onboarding` or `PATCH /api/me/settings` while unverified → `403`; send invalid timezone (`Mars/Phobos`) or empty categories → `422` `VALIDATION_ERROR`; send valid `"UTC"` timezone and retry `POST /api/me/onboarding` after onboarding → `200` returning existing state unchanged → AC-10, AC-11
- [ ] `cd backend && npm run build && npm test && npx eslint "src/**/*.ts" --ignore-pattern "src/generated/**"` → clean pass → AC-1..11
- [ ] `cd frontend && npm run build && npx tsc --noEmit` → clean pass with `proxy.ts` active and all 11 routes prerendered → AC-12, AC-13

## Acceptance-criteria coverage
- AC-1: health endpoint 200/503 + Redis down check
- AC-2: `prisma migrate status`, `pgvector`, and `category_user_lower_name_key`
- AC-3: sign up, console link, duplicate `422`, Resend error resilience
- AC-4: `/verify-email` gate, resend cooldown, token verification, auto sign in
- AC-5: 7 day rolling HttpOnly cookie, refresh persistence, sign out
- AC-6: `/forgot-password` generic success, `/reset-password` revocation, `emailVerified` unchanged
- AC-7: `/api/config/auth` Google flag, auto link verified, error banner unverified
- AC-8: Redis 300s cache, PostgreSQL fallback, epoch rotation on failed delete
- AC-9: rate limit `429` + `Retry-After` + in memory fallback
- AC-10: `/onboarding` timezone (`Africa/Lagos` fallback, `"UTC"` valid), 7 starters, custom category, atomic idempotent retry `200`
- AC-11: `GET /api/me` (with `categories` and `settings`), `PATCH /api/me/settings`, `401`/`403`/`422`
- AC-12: `proxy.ts` four state redirects, `/` redirect when ready, `safe-next` sanitization
- AC-13: diagonal glass `AuthStage`, URL switch, dark/light mode, reduced motion, `/quests` landing
