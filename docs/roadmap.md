# Quest: Project Roadmap

"Quest" is the working name. This app **replaces** the Habit & Goal Tracker.

---

## 1. What we are building

One place for everything you want to do, become or keep doing, with proof of what happened.

| Word | Meaning |
|---|---|
| **Quest** | Something you want to achieve |
| **Step** | A Quest inside another Quest. No depth limit |
| **Entry** | A dated record: what happened, notes, photos, confidence, time spent |
| **Category** | A group such as Travel or Career. AI suggests, you decide |

| Quest type | Example | Progress shows | Finished when |
|---|---|---|---|
| `ONCE` | Fly in a plane | The date and photos | It happens |
| `GROWTH` | Get great at ML | Confidence and time over weeks | You say so |
| `REPEAT` | Study 4 days a week | Streak and heatmap | Never (you can pause it) |

### Rules of the product
1. Adding a Quest or Entry takes a few seconds.
2. AI **suggests**, you **confirm**. It never changes your data on its own.
3. The app works fully when AI is off or broken.
4. A parent Quest is never auto-completed. It shows "3 of 7 steps done" and you decide.
5. Private by default.

### Not in version 1
Social features, XP and badges, challenges, leaderboards, focus timer, payments, admin panel, SMS, real-time sockets. Add one only when you miss it while using the app.

---

## 2. Stack

| Part | Choice | Why |
|---|---|---|
| Web | Next.js 16 (App Router), shadcn/ui, TanStack Query v5 | You already know it |
| Forms | React Hook Form + Zod | Zod also checks AI output |
| UI state | Zustand (only if needed) | Server data stays in TanStack Query |
| API | NestJS 12 (ESM) | Your NestJS learning project |
| Database | PostgreSQL + `pgvector` | Normal data and AI search in one place |
| ORM | **Prisma 7, pinned** | See the note below |
| Auth | Better Auth + `@thallesp/nestjs-better-auth` 2.8.1 or newer | Supports NestJS 12 and includes a security fix |
| Jobs | BullMQ + Redis | AI and email run in the background |
| Photos | Cloudinary, signed direct upload | Files skip your API |
| Email | Resend | Reminders |
| AI | One provider behind an `AiService` | Easy to swap models |

**Why Prisma 7 and not 8:** Prisma 8 has only just become stable, and it has a new schema setup and query style. `npm install prisma` now gives you version 8, so always write `prisma@7`. Prisma 7 still gets fixes for 18 months. Look at upgrading after version 1 ships.

**Node:** use Node 24 LTS (NestJS 12 needs at least 20.19 or 22.12).

---

## 3. Architecture

```
Browser
  │
  ▼
Next.js (web :3001) ── /api/* rewrite ──► NestJS (api :3000)
  │                                          │
  │ signed upload                            ├──► PostgreSQL + pgvector
  ▼                                          │
Cloudinary                                   └──► Redis (BullMQ)
                                                    │
                                                    ▼
                                             Worker ──► AI provider, Resend
```

| Decision | Reason | Cost |
|---|---|---|
| Two projects, no monorepo | Simple, clear boundary | Some types are written twice |
| Next.js rewrites `/api/*` to the API | Same origin, so cookies and CORS stay simple | One extra network hop |
| Steps use `parentId` on the same table | Unlimited depth, one set of code | You must block loops when moving a Quest |
| Load the whole tree as a flat list | One user has few Quests; build the tree in the browser | Revisit at thousands of Quests |
| Poll for AI results | No socket server to run | A short delay |
| Worker runs inside the API at first | One thing to deploy | Split it when jobs slow the API |

---

## 4. Database

`userId` is the Better Auth `user.id`. Run Better Auth's generator to add its tables. This schema passes Prisma 7 validation before those tables are added.

```prisma
generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}

datasource db {
  provider = "postgresql"
}

enum QuestType {
  ONCE
  GROWTH
  REPEAT
}
enum QuestStatus {
  ACTIVE
  PAUSED
  DONE
}
enum EntrySource {
  MANUAL
  AI_CAPTURE
}
enum SuggestionKind {
  CATEGORY
  BREAKDOWN
  CAPTURE
}
enum SuggestionStatus {
  PENDING
  ACCEPTED
  REJECTED
}

model UserSettings {
  userId    String  @id
  timezone  String  @default("Africa/Lagos")
  aiEnabled Boolean @default(true)
}

model Category {
  id     String  @id @default(uuid())
  userId String
  name   String
  color  String
  quests Quest[]

  @@unique([userId, name])
}

model Quest {
  id           String      @id @default(uuid())
  userId       String
  parentId     String?     // null = Quest, set = Step
  categoryId   String?
  title        String
  description  String?
  type         QuestType   @default(ONCE)
  status       QuestStatus @default(ACTIVE)
  timesPerWeek Int?        // REPEAT only, 1 to 7
  reminderTime String?     // "19:30", in the user's timezone
  doneOn       DateTime?   @db.Date
  sortOrder    Int         @default(0)
  deletedAt    DateTime?
  createdAt    DateTime    @default(now())
  updatedAt    DateTime    @updatedAt

  parent   Quest?    @relation("Tree", fields: [parentId], references: [id], onDelete: Cascade)
  steps    Quest[]   @relation("Tree")
  category Category? @relation(fields: [categoryId], references: [id], onDelete: SetNull)
  entries  Entry[]
  quizzes  Quiz[]

  @@index([userId, parentId])
}

model Entry {
  id         String      @id @default(uuid())
  userId     String
  questId    String
  happenedOn DateTime    @db.Date // can be backdated
  note       String?
  confidence Int?        // 1 to 5
  minutes    Int?
  source     EntrySource @default(MANUAL)
  deletedAt  DateTime?
  createdAt  DateTime    @default(now())
  updatedAt  DateTime    @updatedAt

  quest     Quest           @relation(fields: [questId], references: [id], onDelete: Cascade)
  media     Media[]
  embedding EntryEmbedding?

  @@index([userId, happenedOn])
  @@index([questId, happenedOn])
}

model Media {
  id        String   @id @default(uuid())
  entryId   String
  publicId  String   // Cloudinary ID
  width     Int?
  height    Int?
  createdAt DateTime @default(now())

  entry Entry @relation(fields: [entryId], references: [id], onDelete: Cascade)

  @@index([entryId])
}

model EntryEmbedding {
  entryId   String                      @id
  model     String
  embedding Unsupported("vector(1536)") // match your embedding model's size

  entry Entry @relation(fields: [entryId], references: [id], onDelete: Cascade)
}

model AiSuggestion {
  id           String           @id @default(uuid())
  userId       String
  kind         SuggestionKind
  status       SuggestionStatus @default(PENDING)
  input        Json
  output       Json?
  model        String
  inputTokens  Int              @default(0)
  outputTokens Int              @default(0)
  createdAt    DateTime         @default(now())

  @@index([userId, createdAt])
}

model Quiz {
  id         String   @id @default(uuid())
  userId     String
  questId    String
  questions  Json
  score      Int?     // percent
  confidence Int?     // your rating when you took it
  createdAt  DateTime @default(now())

  quest Quest @relation(fields: [questId], references: [id], onDelete: Cascade)

  @@index([questId, createdAt])
}

model Recap {
  id        String   @id @default(uuid())
  userId    String
  weekStart DateTime @db.Date
  stats     Json     // calculated by code
  summary   String?  // written by AI
  createdAt DateTime @default(now())

  @@unique([userId, weekStart])
}
```

**Notes**
- After `auth generate`, add a `user` relation with `onDelete: Cascade` to the models that have `userId`, so deleting an account deletes its data.
- Run `prisma migrate dev --create-only`, add `CREATE EXTENSION IF NOT EXISTS vector;` to the top of the SQL, then apply it.
- `happenedOn` is the day in **your** timezone. `createdAt` is when you typed it. Keep them separate.
- Deleting is soft. Hide the whole subtree and offer Undo.
- Streaks count distinct days, so two Entries on one day count once.
- Give each new user a set of starter categories: Travel, Career, Learning, Health, Money, Fun, Personal.

---

## 5. API

```
# Auth is mounted by Better Auth at /api/auth/*

GET    /api/me
PATCH  /api/me/settings
DELETE /api/me
GET    /api/export

GET    /api/quests                      flat list; the web app builds the tree
POST   /api/quests
GET    /api/quests/:id
PATCH  /api/quests/:id
POST   /api/quests/:id/move             { parentId, sortOrder }
DELETE /api/quests/:id                  soft delete
POST   /api/quests/:id/restore

GET    /api/quests/:id/entries
POST   /api/quests/:id/entries
PATCH  /api/entries/:id
DELETE /api/entries/:id
GET    /api/timeline?cursor=

POST   /api/media/signature
POST   /api/entries/:id/media
DELETE /api/media/:id

GET/POST      /api/categories
PATCH/DELETE  /api/categories/:id

POST   /api/ai/capture
POST   /api/ai/quests/:id/breakdown
GET    /api/ai/suggestions/:id
POST   /api/ai/suggestions/:id/accept
POST   /api/ai/suggestions/:id/reject
POST   /api/ai/ask
POST   /api/ai/quests/:id/quiz
POST   /api/ai/quizzes/:id/answers
GET    /api/recaps/latest

GET    /api/health
```

---

## 6. AI design

| Feature | Input | Output | You learn |
|---|---|---|---|
| Auto-category | Quest title + your categories | One category, or a new name | Structured output |
| Break down | A Quest and its current Steps | Up to 7 suggested Steps | Prompt design |
| Quick capture | "Flew to Lagos yesterday, first time!" | A draft Entry for the right Quest | Tool calling |
| Ask your history | "When did I last study neural networks?" | An answer with links to Entries | Embeddings, RAG |
| Confidence check | Your notes on a `GROWTH` Quest | 5 questions and a score, next to your own rating | Generation and grading |
| Weekly recap | Numbers your code calculated | A short written summary | Scheduled jobs, grounding |

### How quick capture works
1. Send the sentence, today's date in your timezone, and your Quest titles and IDs.
2. The model returns `{ questId | newQuestTitle, happenedOn, note, confidence? }`.
3. Check it with Zod. Check that `questId` belongs to you.
4. Show a confirm card.
5. Save only after you tap Confirm.

### Guardrails for every AI call
- Validate the output. Retry once, then fail quietly and keep the manual form.
- Filter by `userId` in the database **before** any vector search.
- Set a daily limit per user and a monthly spending cap at the provider.
- Log model, tokens and accept/reject in `AiSuggestion`.
- Respect the "AI off" setting, and send only the data the feature needs.
- A quiz score is an estimate. Let yourself mark a question as unfair.

### Evals
Keep a file of at least 20 example sentences with the correct result, including hard ones ("last Friday", no matching Quest, two events in one sentence). Run it after every prompt or model change and record the score.

### Later: real machine learning
After a few months of data, try predicting which Quests will stall. Start with a simple rule ("no Entry for 21 days"), then see if a model can beat it.

---

## 7. Phases

Estimates assume 10 to 15 hours a week beside your job. About **15 weeks** in total, with a usable app after about 6.

### Phase 0: Setup (3 to 4 days)
- [ ] Create both projects, Docker Compose, env validation
- [ ] Health check for the database and Redis

**Done when:** one command starts the database and Redis, and both apps run.

### Phase 1: Auth and Quests (2 weeks)
- [ ] Better Auth: email and Google
- [ ] Quest CRUD, Steps, move, soft delete and restore
- [ ] Categories (manual)
- [ ] Tree view with expand and collapse
- [ ] Tests: you cannot read another user's Quest; you cannot move a Quest inside itself

**Done when:** you can build a three-level tree and it survives a refresh.
**You learn:** modules, DTOs, pipes, guards, Prisma relations.

### Phase 2: Entries and photos (2 weeks)
- [ ] Entry CRUD with backdating, confidence and minutes
- [ ] Signed Cloudinary upload, private delivery, size and type limits
- [ ] Timeline and confidence chart
- [ ] "Mark as done" with date and photo

**Done when:** you can record your first flight with a picture from your phone.
**You learn:** transactions, pagination, third-party services.

### Phase 3: Ship it (1 week)
- [ ] Deploy web, API, Postgres (with pgvector) and Redis
- [ ] Database backups, and test one restore
- [ ] Error tracking and rate limiting
- [ ] Installable web app (PWA manifest and icons)

**Done when:** you use it daily on your phone.

### Phase 4: AI basics (2 weeks)
- [ ] `AiService`, BullMQ queue, `AiSuggestion` logging
- [ ] Auto-category and Break down
- [ ] First eval file

**Done when:** you accept most category suggestions without editing.
**You learn:** queues, retries, structured output.

### Phase 5: Quick capture (1.5 weeks)
- [ ] Capture box, confirm card, date parsing
- [ ] Expand the evals

**Done when:** at least 18 of 20 test sentences give the right Quest and date.

### Phase 6: Repeat Quests (2 weeks) — the habit tracker merge
- [ ] Weekly targets, one-tap check-in, "Today" screen
- [ ] Streaks and heatmap
- [ ] Email reminders in your timezone
- [ ] Unit tests for streaks (week boundaries, backdated Entries)

**Done when:** backdating or deleting a check-in gives the correct streak.
**You learn:** scheduled and delayed jobs.

### Phase 7: Ask your history (2 weeks)
- [ ] Embed notes in the background; re-embed on edit
- [ ] Similarity search, then answers with links to Entries
- [ ] Say "I couldn't find that" when nothing matches

**Done when:** answers point to real Entries and never invent events.

### Phase 8: Confidence check and recap (2 weeks)
- [ ] Quiz from your notes, score beside your rating
- [ ] Weekly recap: code does the maths, AI writes the words
- [ ] Data export and account deletion (move earlier if others sign up)

**Done when:** you can see where you feel confident but score low.

---

## 8. Project structure

```
quest/
├── docker-compose.yml
├── api/src/
│   ├── auth/  quests/  entries/  media/  categories/
│   ├── ai/          service, prompts, processors, evals
│   ├── reminders/  recaps/
│   └── prisma/  common/
└── web/src/
    ├── app/(auth)/  app/(app)/today  quests  timeline  settings
    ├── features/    quests  entries  ai
    ├── components/ui/
    └── lib/         api client, auth client, query keys
```

Keep your conventions: API functions end in `Api`, query hooks return `useQuery` directly, and mutations invalidate keys in `onSuccess`.

---

## 9. First steps

```bash
mkdir quest && cd quest
npm i -g @nestjs/cli@12
nest new api --package-manager npm        # choose ESM
npx create-next-app@latest web --typescript --tailwind --app

cd api
npm i @nestjs/config @nestjs/swagger @nestjs/throttler
npm i better-auth @thallesp/nestjs-better-auth@^2.8.1
npm i @prisma/client@7 @prisma/adapter-pg pg dotenv
npm i -D prisma@7
npx prisma init --output ../src/generated/prisma
```

`quest/docker-compose.yml`:

```yaml
services:
  db:
    image: pgvector/pgvector:pg17
    environment:
      POSTGRES_USER: quest
      POSTGRES_PASSWORD: quest   # local only
      POSTGRES_DB: quest
    ports: ["5432:5432"]
    volumes: [pgdata:/var/lib/postgresql/data]
  redis:
    image: redis:7
    ports: ["6379:6379"]
volumes:
  pgdata:
```

**Watch out for**
- Prisma 7 keeps the database URL in its config file (`prisma.config.ts`, or `prisma7.config.ts` on 7.10+), not in the schema. It also needs the `@prisma/adapter-pg` adapter in `PrismaService`.
- In an ESM project, relative imports end in `.js`.
- `nestjs-better-auth` 2.x needs `bodyParser: false` in `main.ts`. Version 3 is still a release candidate.
- Next.js 16 uses `proxy.ts` where older versions used `middleware.ts`. Still check auth in the API.

**Build order for Phase 1:** database → PrismaModule → Better Auth → sign up and sign in from the web → Quest API → tree UI.
