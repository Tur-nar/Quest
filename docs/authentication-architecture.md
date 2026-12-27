# Authentication & Multi-Tenant Authorization Architecture

This guide documents the complete authentication, session management, email verification, onboarding, invitation, and organization-scoped RBAC system used across the **TeamOS** NestJS backend and Next.js App Router frontend. It is written as a practical blueprint so you can replicate the architecture in another project.

---

## 1. High-Level Architecture & Stack

TeamOS uses **[Better Auth](https://www.better-auth.com/)** as the core identity and multi-tenancy engine, embedded inside **NestJS**, backed by **PostgreSQL + Prisma**, and consumed by **Next.js (App Router)** via `better-auth/react`, **Axios**, and **TanStack Query**.

### Core Packages

| Side | Package | Role |
| :--- | :--- | :--- |
| Backend | `better-auth` (`^1.6.23`) | Auth endpoints, session tokens, email verification, `organization` plugin |
| Backend | `@thallesp/nestjs-better-auth` (`^2.7.0`) | Mounts Better Auth into NestJS, global `AuthGuard`, `@Session()`, `@Public()` |
| Backend | `@prisma/client` + `@prisma/adapter-pg` (`^7.8.0`) | Database persistence for Better Auth tables + custom domain tables |
| Frontend | `better-auth` (`^1.7.3` / `^1.7.29`) | Typed `createAuthClient` + `organizationClient` plugin |
| Frontend | `@tanstack/react-query` (`^5.x`) | Session/organization caching and mutation lifecycle |
| Frontend | `axios` (`^1.x`) | Credentialed HTTP client for NestJS `/api/v1/*` endpoints |
| Both | `zod` / `class-validator` | Input validation & API contract enforcement |

### Architectural Split

```mermaid
flowchart LR
    Browser["Next.js Client (Browser)"]
    Proxy["Next.js Edge Proxy (proxy.ts)"]
    AuthAPI["NestJS + Better Auth (/api/auth/*)"]
    AppAPI["NestJS Domain API (/api/v1/*)"]
    WS["Socket.IO Gateway (TaskGateway)"]
    DB[("PostgreSQL (Prisma)")]

    Browser -- "credentials: include" --> AuthAPI
    Browser -- "withCredentials: true" --> AppAPI
    Browser -- "Cookie handshake" --> WS
    Proxy -- "Same-host session check" --> AuthAPI
    AuthAPI --> DB
    AppAPI -- "Global AuthGuard + RolesGuard" --> DB
    WS -- "Session token lookup" --> DB
```

**Key boundary:**
- **`/api/auth/*`** is handled directly by Better Auth (sign-up, sign-in, sign-out, get-session, verify-email, organization CRUD, invitations, `setActive`).
- **`/api/v1/*`** is handled by NestJS controllers, protected globally by `@thallesp/nestjs-better-auth` (`AuthGuard`) and `RolesGuard`, with organization context resolved from the Better Auth session (`activeOrganizationId`) or the `x-org-id` header fallback.

---

## 2. Database Schema (Prisma)

Better Auth stores users, sessions, accounts, verification tokens, organizations, members, and invitations in PostgreSQL ([backend/prisma/schema.prisma](backend/prisma/schema.prisma)).

TeamOS extends two core Better Auth models with application-specific fields:
1. `User.onboarded` (`Boolean @default(false)`): separates **verified account** from **completed workspace onboarding**.
2. `Organization.brandColor` (`String?`): stores custom workspace theming set during onboarding or settings.
3. `Session.activeOrganizationId` (`String?`): added by Better Auth's `organization` plugin to persist the user's currently active tenant on the session row.

```prisma
model User {
  id            String   @id
  name          String
  email         String   @unique
  emailVerified Boolean  @default(false)
  image         String?
  onboarded     Boolean  @default(false) // Custom field
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  sessions    Session[]
  accounts    Account[]
  members     Member[]
  invitations Invitation[]

  @@map("user")
}

model Session {
  id                   String   @id
  expiresAt            DateTime
  token                String   @unique
  createdAt            DateTime @default(now())
  updatedAt            DateTime @updatedAt
  ipAddress            String?
  userAgent            String?
  userId               String
  user                 User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  activeOrganizationId String?

  @@index([userId])
  @@map("session")
}

model Account {
  id                    String    @id
  accountId             String
  providerId            String
  userId                String
  user                  User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  accessToken           String?
  refreshToken          String?
  idToken               String?
  accessTokenExpiresAt  DateTime?
  refreshTokenExpiresAt DateTime?
  scope                 String?
  password              String?
  createdAt             DateTime  @default(now())
  updatedAt             DateTime  @updatedAt

  @@index([userId])
  @@map("account")
}

model Verification {
  id         String   @id
  identifier String
  value      String
  expiresAt  DateTime
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt

  @@index([identifier])
  @@map("verification")
}

model Organization {
  id         String   @id
  name       String
  slug       String   @unique
  logo       String?
  createdAt  DateTime
  metadata   String?
  brandColor String?  // Custom field

  members     Member[]
  invitations Invitation[]

  @@map("organization")
}

enum Role {
  owner
  admin
  supervisor
  member
}

model Member {
  id             String       @id
  organizationId String
  organization   Organization @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  userId         String
  user           User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  role           Role         @default(member)
  createdAt      DateTime

  @@index([organizationId])
  @@index([userId])
  @@map("member")
}

model Invitation {
  id             String       @id
  organizationId String
  organization   Organization @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  email          String
  role           String?
  status         String       @default("pending")
  expiresAt      DateTime
  createdAt      DateTime     @default(now())
  inviterId      String
  user           User         @relation(fields: [inviterId], references: [id], onDelete: Cascade)

  @@index([organizationId])
  @@index([email])
  @@map("invitation")
}
```

---

## 3. Backend Implementation (NestJS)

### 3.1 NestJS Bootstrap (`backend/src/main.ts`)

Three bootstrap settings are mandatory for Better Auth + credentialed cookies to work inside NestJS:

1. **`bodyParser: false`:** Better Auth handles raw request parsing on `/api/auth/*`. Enabling NestJS's default body parser consumes the request stream before Better Auth sees it, causing auth POST routes to hang or fail. `@thallesp/nestjs-better-auth` re-applies JSON/urlencoded parsing for normal NestJS routes.
2. **CORS with `credentials: true`:** Required so browsers send and store `HttpOnly` session cookies across origins/ports. Include `x-org-id` in `allowedHeaders` for explicit org scoping.
3. **Global Prefix `/api/v1`:** Applies to NestJS controllers, while Better Auth remains mounted at `/api/auth/*`.

```ts
const app = await NestFactory.create(AppModule, {
  bodyParser: false,
});

app.use(helmet());
app.setGlobalPrefix('/api/v1');

app.enableCors({
  origin: process.env.FRONTEND_URL?.split(',').map((o) => o.trim()).filter(Boolean),
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-org-id'],
});
```

### 3.2 Better Auth Configuration (`backend/src/lib/auth.ts`)

Better Auth is initialized as a standalone singleton (`export const auth = betterAuth(...)`) using `prismaAdapter(prisma, { provider: 'postgresql' })`:

- **`baseURL` & `trustedOrigins`:** Set `baseURL: process.env.BETTER_AUTH_URL` (the backend origin) and list all allowed frontend origins in `BETTER_AUTH_TRUSTED_ORIGINS` (comma-separated). Better Auth rejects state-changing requests whose `Origin`/`Referer` is not in `trustedOrigins`.
- **Email & Password + Verification:**
  ```ts
  emailAndPassword: { enabled: true },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, token }) => {
      const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3001';
      const verifyUrl = `${frontendUrl}/verify-email?token=${token}`;
      // Render HTML email and send via MailService (Resend / Nodemailer)
    },
  },
  ```
  Notice the verification link points to the **frontend route** (`/verify-email?token=...`), not directly to `/api/auth/verify-email`. The frontend page calls `authClient.verifyEmail({ query: { token } })` and handles UI feedback and post-verification routing.
- **Custom User Field (`onboarded`):**
  ```ts
  user: {
    additionalFields: {
      onboarded: {
        type: 'boolean',
        defaultValue: false,
      },
    },
  },
  ```
  This exposes `user.onboarded` on `get-session`, `sign-in`, and `sign-up` responses.
- **Environment-Aware Cookie Attributes:**
  ```ts
  advanced: {
    defaultCookieAttributes: process.env.NODE_ENV === 'production'
      ? {
          sameSite: 'none' as const,
          secure: true,
          partitioned: true,
        }
      : {
          // On HTTP localhost, SameSite=None + Secure causes browsers to drop cookies.
          sameSite: 'lax' as const,
          secure: false,
        },
  },
  ```
  - **Production (HTTPS, potentially cross-domain frontend & backend):** `SameSite=None; Secure; Partitioned` allows cross-site credentialed fetch/XHR/WebSocket requests.
  - **Local development (HTTP `localhost`):** `SameSite=Lax; Secure=false` ensures browsers store the cookie over HTTP.
- **Organization Plugin (`plugins: [organization(...)]`):**
  - Registers custom RBAC (`ac`, `roles`).
  - Sets `creatorRole: 'owner'`, `allowUserToCreateOrganization: true`, `organizationLimit: 2`, `membershipLimit: 100`, `invitationExpiresIn: 86400` (1 day).
  - Adds `brandColor` as an optional input field on `organization`.
  - Hooks `sendInvitationEmail` to email `${frontendUrl}/invite/${invitation.id}`.

### 3.3 NestJS Module Mounting & Global Auth Guard (`backend/src/app.module.ts`)

```ts
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    MailModule,
    AuthModule.forRoot({ auth }),
    // ...feature modules
  ],
  providers: [AppService, ResponseInterceptor, RolesGuard],
})
export class AppModule {}
```

`AuthModule.forRoot({ auth })` automatically:
1. Mounts all Better Auth routes under `/api/auth/*`.
2. Registers a **global `AuthGuard`** across all NestJS routes. Every controller route requires a valid Better Auth session by default unless opted out with `@Public()` (from `@thallesp/nestjs-better-auth`).
3. Attaches `request.session` (and `request.user`) to authenticated requests, injectable via `@Session() session: UserSession`.

### 3.4 RBAC, Active Organization Resolution & Guards

#### Shared Access Control Matrix (`backend/src/lib/auth/permissions.ts`)

Using `createAccessControl(statement)` from `better-auth/plugins/access`, four roles are defined and mirrored identically on the frontend (`lib/auth/access-control.ts`):

- `owner`: full access across `organization`, `member`, `invitation`, `department`, `task`, `target`, `performance`, `complaint`.
- `admin`: same as `owner` except `organization: ['update']` (cannot delete organization; service layer also checks `outranks()`).
- `supervisor`: `invitation: ['create']`, `department: ['update']`, `task: ['create', 'update', 'assign']`, `target: ['create', 'update']`, `performance: ['view']`.
- `member`: `task: ['update']`.

A rank utility (`backend/src/lib/common/constants/role-rank.ts`) enforces strict hierarchy (`owner: 3 > admin: 2 > supervisor: 1 > member: 0`) via `outranks(actingRole, targetRole)` whenever modifying or removing other members.

#### Resolving the Active Organization (`@CurrentOrg()`)

In `backend/src/lib/common/decorators/current-org/current-org.decorator.ts`:

```ts
const orgId: string | undefined =
  request.session?.session?.activeOrganizationId ??
  request.session?.activeOrganizationId ??
  request.headers?.['x-org-id'];

if (!orgId) {
  throw new BadRequestException('No active organization. Call organization.setActive() first.');
}
```

Every tenant-scoped controller method injects `@CurrentOrg() orgId: string` and passes `orgId` as the first argument to its service method.

#### Role Enforcement (`RolesGuard`)

In `backend/src/lib/common/guards/roles.guard.ts`:
1. Reads `@Roles(...roles)` metadata via NestJS `Reflector`. If no `@Roles()` decorator is present, returns `true` (any authenticated user passes, though `@CurrentOrg()` will still enforce active org if used).
2. Reads `userId` from `request.session?.user?.userId ?? request.user?.id` and `orgId` from session `activeOrganizationId` or `x-org-id` header.
3. Queries `prisma.member.findFirst({ where: { userId, organizationId: orgId }, select: { role: true } })`.
4. Stores `request._currentRole = membership.role` (readable via `@CurrentRole()`) and throws `ForbiddenException` if not a member or if `membership.role` is not in `requiredRoles`.

### 3.5 Auth-Supporting Custom Endpoints

| Method & Path | Auth Requirements | Purpose |
| :--- | :--- | :--- |
| `PATCH /api/v1/users/me/complete-onboarding` | Session cookie only (**no `x-org-id`**) | Idempotently sets `User.onboarded = true` |
| `GET /api/v1/users` | Session cookie only | Returns user profile + `members[]` across all organizations (used for workspace picking/switching) |
| `GET /api/v1/users/me` | Session + `@CurrentOrg()` | Returns user profile, `activeRole`, and org-scoped `UserProfile` |
| `POST /api/v1/upload/org-logo` | Session cookie only (**no `x-org-id`**) | Uploads logo to Cloudinary before an org exists |
| `GET /api/v1/invitations/:id` | `@Public()` (no auth) | Returns sanitized `PublicInvitationDto` (`organizationName`, `slug`, `logo`, `role`, `inviterEmail`) so unauthenticated invitees can preview before signing in/up |

### 3.6 WebSocket Authentication (`backend/src/gateway/task.gateway.ts`)

Socket.IO connections cannot use NestJS HTTP `@Session()` directly, so `TaskGateway.handleConnection(client: Socket)` authenticates during the handshake:

1. Reads `client.handshake.headers.cookie` and parses `better-auth.session_token`. *(Note: in production HTTPS setups where Better Auth sets `__Secure-better-auth.session_token`, check both cookie names.)*
2. Extracts the unsigned token prefix (`rawCookieValue.split('.')[0]`).
3. Queries `prisma.session.findUnique({ where: { token } })` and validates:
   - Session exists and `session.expiresAt > new Date()`.
   - `session.activeOrganizationId` is present.
   - `prisma.member.findFirst({ where: { userId, organizationId } })` confirms membership.
4. Attaches `client.data.{userId, orgId, role}` and joins rooms `org:${orgId}` and `user:${userId}`.
5. Runs a 30-second heartbeat (`setInterval`) to re-check session expiry and active organization changes, disconnecting stale sockets cleanly.

---

## 4. Frontend Implementation (Next.js App Router)

TeamOS exposes two frontend variations in this repo:
- **`frontend/`**: The full production app with org-slug dashboard routes (`/dashboard/[orgSlug]/...`), invite landing (`/invite/[invitationId]`), `OrgPicker`, and `OrgScopedClientLayout`.
- **`Team-os-old/`**: Streamlined auth + onboarding + dashboard scaffold structured cleanly to match `AGENTS.md`.

Below is the canonical pattern combining the structure and fixes verified across both.

### 4.1 Folder Structure (Type-First)

```text
app/
├── (auth)/                   # Public & onboarding routes (no dashboard sidebar)
│   ├── layout.tsx
│   ├── sign-in/page.tsx      # (or login/page.tsx)
│   ├── [orgSlug]/sign-in/page.tsx
│   ├── sign-up/page.tsx
│   ├── verify-email/page.tsx
│   └── onboarding/page.tsx
├── (dashboard)/              # Protected workspace routes
│   ├── layout.tsx
│   └── dashboard/page.tsx
├── invite/[invitationId]/page.tsx
├── layout.tsx                # Root layout composing ThemeProvider, QueryProvider, Toaster
components/
├── auth/                     # SessionGuard, SignOutButton, VerifyEmailContent
├── common/                   # AuthShell, SessionLoader
├── dashboard/                # OrgPicker, OrgScopedClientLayout
├── forms/                    # SignInForm, SignUpForm (React Hook Form + Zod)
└── onboarding/               # WorkspaceStep, InviteStep, CompletionStep
constants/
├── routes.ts                 # AUTH_ROUTES & APP_ROUTES
└── query-keys.ts             # authKeys, organizationKeys, invitationKeys, userKeys
hooks/
├── use-auth.ts
├── use-organization.ts
└── use-invitation.ts
lib/
├── api/
│   ├── client.ts             # Axios instance + error normalization interceptor
│   ├── auth.api.ts
│   ├── organization.api.ts
│   └── user.api.ts
├── auth/
│   ├── auth-client.ts        # Better Auth React client + typed session helpers
│   ├── access-control.ts     # Shared ac + roles mirror
│   └── safe-next.ts          # Open-redirect sanitizer for ?next= / ?redirect=
└── query-client.ts
providers/
├── query-provider.tsx
├── theme-provider.tsx
└── active-org-provider.tsx
types/
├── auth.ts
├── organization.ts
└── user.ts
proxy.ts                      # Edge session gate (Next.js 16)
```

### 4.2 Better Auth Client & Helpers (`lib/auth/auth-client.ts`)

```ts
import { createAuthClient } from "better-auth/react";
import { organizationClient } from "better-auth/client/plugins";
import { ac, roles } from "@/lib/auth/access-control";

export const authClient = createAuthClient({
  baseURL: process.env.NEXT_PUBLIC_API_URL,
  basePath: "/api/auth",
  plugins: [
    organizationClient({
      ac,
      roles,
      schema: {
        organization: {
          additionalFields: {
            brandColor: { type: "string", required: false, input: true },
          },
        },
      },
    }),
  ],
  fetchOptions: {
    credentials: "include",
  },
});
```

Two helper functions avoid unsafe `any` casts in components:
- `asSessionUser(user)`: casts `session.user` to include `onboarded: boolean` and `emailVerified: boolean`.
- `getActiveOrganizationId(session)`: safely reads `session?.session?.activeOrganizationId`.

### 4.3 Axios Client & API Layer (`lib/api/client.ts` + `lib/api/*.api.ts`)

```ts
export const client = axios.create({
  baseURL: `${process.env.NEXT_PUBLIC_API_URL}/api/v1`,
  withCredentials: true,
  headers: { Accept: "application/json" },
});

client.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const message =
      error.response?.data?.message ??
      error.response?.data?.error?.message ??
      "An unexpected error occurred";
    return Promise.reject(new Error(message));
  },
);
```

- Every NestJS request sets `withCredentials: true` so the Better Auth session cookie is automatically sent.
- API functions (`SignInApi`, `SignUpApi`, `ListOrganizationsApi`, `SetActiveOrganizationApi`, `CompleteOnboardingApi`, etc.) wrap either `authClient.*` (checking `{ data, error }` and throwing `new Error(error.message)`) or `client.*` (validating envelopes with Zod where needed).

### 4.4 TanStack Query Hooks (`hooks/use-auth.ts`, `hooks/use-organization.ts`)

- `useSession()` wraps `authClient.getSession()` under `authKeys.session()`.
- Auth & organization mutations **await** `queryClient.invalidateQueries(...)` inside `onSuccess`:
  ```ts
  export function useSignIn() {
    const queryClient = useQueryClient();

    return useMutation({
      mutationFn: (payload: SignInValues) => SignInApi(payload),
      onSuccess: async () => {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: authKeys.session() }),
          queryClient.invalidateQueries({ queryKey: authKeys.user() }),
        ]);
      },
    });
  }
  ```
  **Why `await` matters:** In TanStack Query v5, awaiting `invalidateQueries` inside the hook's `onSuccess` ensures the fresh session is loaded into cache *before* the component's `onSuccess` callback runs `router.replace('/dashboard')`—preventing a flash or stale-session redirect loop when the destination route mounts.

### 4.5 Route Protection: Edge `proxy.ts` + Client `SessionGuard`

TeamOS enforces a strict 4-state routing machine across every request:

| User State | Allowed Routes | Redirect Target |
| :--- | :--- | :--- |
| **Unauthenticated** | `/`, `/sign-in`, `/sign-up`, `/verify-email`, `/[orgSlug]/sign-in`, `/invite/[id]` | `/sign-in?next=<requestedPath>` |
| **Authenticated, `!emailVerified`** | `/verify-email` (+ public routes) | `/verify-email` |
| **Verified, `!onboarded`** | `/onboarding` (+ public/invite routes) | `/onboarding` |
| **Verified & `onboarded`** | `/dashboard/**`, `/invite/[id]` | Auth/onboarding routes redirect to `/dashboard` |

#### Same-Host vs Cross-Origin Cookie Caveat (Crucial!)

In Next.js 16, `proxy.ts` runs on the **frontend server**:
1. **Same-host deployments** (e.g., frontend `localhost:3001` + backend `localhost:3000`, or frontend `app.domain.com` + backend `app.domain.com` behind a reverse proxy):
   - Browser sends Better Auth cookies (`better-auth.session_token` or `__Secure-better-auth.session_token`) to `proxy.ts`.
   - `proxy.ts` forwards `request.headers.get('cookie')` to `GET ${API_URL}/api/auth/get-session` and enforces redirects at the edge before rendering any HTML.
2. **Cross-origin deployments** (e.g., frontend `localhost:3000` or `app.vercel.app` talking directly to `api.onrender.com`):
   - Cookies set by `api.onrender.com` are scoped to `api.onrender.com` and are **never sent** to the Next.js server (`proxy.ts`).
   - If `proxy.ts` blindly checks `request.cookies`, it sees no cookie and traps users in `/sign-in?next=%2Fdashboard` right after a successful login!
   - **Solution implemented in `Team-os-old`:** `proxy.ts` checks `if (apiUrl.hostname !== request.nextUrl.hostname) return NextResponse.next();` and delegates enforcement to a client-side `SessionGuard` in `app/(auth)/layout.tsx` and `app/(dashboard)/layout.tsx`, which reads the live session directly from the API via `useSession()`.

---

## 5. End-to-End User Flows

### 5.1 Sign-Up & Email Verification

```mermaid
sequenceDiagram
    actor User
    participant FE as Next.js (/sign-up, /verify-email)
    participant BA as Better Auth (/api/auth)
    participant Mail as Resend / MailService

    User->>FE: Submits name, email, password (optionally saves ?redirect= in sessionStorage)
    FE->>BA: POST /api/auth/sign-up/email
    BA->>Mail: Triggers sendVerificationEmail (verifyUrl = FRONTEND_URL/verify-email?token=...)
    BA-->>FE: Returns user (emailVerified: false, onboarded: false)
    FE->>FE: Redirects to /verify-email
    User->>FE: Clicks verification link in email (/verify-email?token=...)
    FE->>BA: GET /api/auth/verify-email?token=...
    BA-->>FE: { status: true, user: { emailVerified: true } } + sets session cookie (autoSignInAfterVerification)
    FE->>FE: Restores post_verify_redirect (e.g. /invite/:id?from=signup) or routes to /onboarding
```

### 5.2 Sign-In & Multi-Organization Context Resolution

Better Auth does **not** automatically set `activeOrganizationId` when creating a fresh session on `signIn.email`—it starts as `null`.

```mermaid
sequenceDiagram
    actor User
    participant Login as /sign-in
    participant BA as Better Auth (/api/auth)
    participant Dash as /dashboard (DashboardView / OrgPicker)

    User->>Login: Submits email + password
    Login->>BA: POST /api/auth/sign-in/email
    BA-->>Login: Session cookie set (activeOrganizationId: null)
    Login->>Login: Invalidate authKeys.session(), route by emailVerified / onboarded -> /dashboard
    Dash->>BA: GET /api/auth/get-session + GET /api/auth/organization/list
    alt User has 1 organization
        Dash->>BA: POST /api/auth/organization/set-active { organizationId }
        Dash->>User: Renders organization workspace (or /dashboard/[orgSlug])
    else User has multiple organizations & activeOrganizationId is null
        Dash->>User: Renders OrgPicker workspace selector
        User->>Dash: Selects organization
        Dash->>BA: POST /api/auth/organization/set-active { organizationId }
        Dash->>User: Navigates into workspace
    end
```

In `frontend/`, `/dashboard/[orgSlug]/layout.tsx` (`OrgScopedClientLayout`) also synchronizes the URL slug with the session: if the user navigates directly to `/dashboard/acme-corp`, it matches `"acme-corp"` against `useListOrganizations()` and calls `setActive({ organizationId })` automatically if `activeOrganizationId !== resolvedOrg.id`.

### 5.3 Organization Creator Onboarding (`/onboarding`)

1. **Upload Logo (optional):** Client crops/fits image to 400×400 PNG and calls `POST /api/v1/upload/org-logo` (`FormData` field `logo`). Requires session, no `x-org-id`.
2. **Create Organization:** Calls `authClient.organization.create({ name, slug, logo, brandColor })`. (On slug conflict, generates a unique suffix and retries.)
3. **Activate Organization:** Calls `authClient.organization.setActive({ organizationId })` so `session.activeOrganizationId` is set.
4. **Invite Teammates (optional):** Calls `authClient.organization.inviteMember({ email, role, organizationId })` for up to 5 teammates.
5. **Finalize Onboarding:** Calls `PATCH /api/v1/users/me/complete-onboarding` to set `User.onboarded = true`, invalidates `authKeys.session()`, and redirects to `/dashboard`.

### 5.4 Invited User Flow (`/invite/[invitationId]`)

1. Invitee opens `${FRONTEND_URL}/invite/${invitationId}` from the email.
2. Page calls public endpoint `GET /api/v1/invitations/:id` to show org name, logo, assigned role, and inviter email without requiring login.
3. If unauthenticated:
   - **"Sign in"** navigates to `/login?redirect=/invite/${invitationId}?from=login`.
   - **"Create account"** navigates to `/sign-up?email=${inviteEmail}&redirect=/invite/${invitationId}?from=signup` (stored in `sessionStorage` as `post_verify_redirect` across email verification).
4. Once authenticated, user clicks **"Accept Invitation"** (`useAcceptAndJoin`):
   1. `authClient.organization.acceptInvitation({ invitationId })`
   2. `authClient.organization.setActive({ organizationId })`
   3. `PATCH /api/v1/users/me/complete-onboarding`
   4. Invalidates `authKeys.session()`, `authKeys.user()`, and `organizationKeys.all`, then redirects to `/dashboard` (bypassing `/onboarding`).

*(Alternative path: if an invited user signs up directly without using the email link and lands on `/onboarding`, `useListUserInvitations()` fetches pending invitations by their email and shows an `InvitationsDialog` where they can accept, activate, and complete onboarding directly.)*

---

## 6. Environment Variables Checklist

### Backend (`backend/.env`)

```env
DATABASE_URL="postgresql://user:pass@host:5432/db"
BETTER_AUTH_SECRET="your-random-32+-char-secret"
BETTER_AUTH_URL="http://localhost:3000" # Public URL of the NestJS/Better Auth backend
BETTER_AUTH_TRUSTED_ORIGINS="http://localhost:3001,http://localhost:3000"
FRONTEND_URL="http://localhost:3001"
NODE_ENV="development" # Triggers Secure+SameSite=None+Partitioned cookies when "production"

# Email & Uploads
RESEND_API_KEY="re_..."
CLOUDINARY_CLOUD_NAME="..."
CLOUDINARY_API_KEY="..."
CLOUDINARY_API_SECRET="..."
```

### Frontend (`frontend/.env.local`)

```env
NEXT_PUBLIC_API_URL=http://localhost:3000
```

---

## 7. Replication Gotchas & Lessons Learned

1. **Always set `bodyParser: false` in `NestFactory.create`:** Without it, `@thallesp/nestjs-better-auth` cannot parse `/api/auth/*` request bodies.
2. **Keep `FRONTEND_URL` and `NEXT_PUBLIC_API_URL` ports distinct locally:** NestJS defaults to port `3000`; run Next.js on `3001` (`next dev -p 3001`) so `localhost:3001` and `localhost:3000` don't collide and still share `localhost` cookies.
3. **Always handle `activeOrganizationId === null` after login:** Fresh sessions created by `signIn.email` have no active organization. Never throw a dead-end error on login for multi-org users—redirect to `/dashboard` and render an `OrgPicker` (or auto-activate when `orgs.length === 1`).
4. **Match `proxy.ts` to your deployment topology:** Only read Better Auth cookies inside Next.js `proxy.ts` when frontend and backend share the same hostname; otherwise let client-side `SessionGuard` (`useSession()`) enforce auth/verification/onboarding redirects.
5. **Open-redirect protection:** Always validate `?next=` and `?redirect=` query params with an internal-path sanitizer (`safe-next.ts`) before calling `router.replace()`.
6. **WebSocket cookie names in production:** When deploying over HTTPS with `NODE_ENV=production`, Better Auth prefixes `Secure` cookies with `__Secure-better-auth.session_token`. Ensure any WebSocket gateway cookie parser checks both `better-auth.session_token` and `__Secure-better-auth.session_token`.
7. **Await `invalidateQueries` in auth mutations:** Awaiting session cache invalidation inside `useSignIn` / `useCompleteOnboarding` / `useSetActiveOrganization` prevents stale-cache redirects during immediate `router.replace()` transitions.
