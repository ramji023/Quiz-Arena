# QuizArena — Backend Wiring Plan

Goal: make every control that is currently UI-only actually work, **without changing the existing look**.
New screens that don't exist yet (Leagues page, All Arenas page, notification dropdown, public share page) will reuse the existing design tokens and components (cards, table, pagination bar) so they look native.

---

## 0. What I found in the code (current state)

| Area | Status today |
|---|---|
| `/home` hero buttons (Quick Play, View Leagues) | No handlers |
| Featured Arenas | 3 hardcoded cards, same Google image, "View All" → `#` |
| Arena generation | `arenaGenerator.ts` is half-built: `flatMap` callback never returns its promises (runs fire-and-forget), `saveArenaQuiz()` is empty, JSON parsed without `cleanJson`, never scheduled |
| Arena schema | `Arena` + `ArenaQuiz` added (uncommitted migration). `Question` can now belong to `Quiz` **or** `ArenaQuiz`, but `HostedQuizzes.quizId` is still required → an arena quiz **cannot be hosted** with this design |
| Quiz library | Difficulty tabs, sort `<select>`, bookmark icon: no logic. `getAllQuiz` returns every quiz, no pagination |
| `QuizCard` / `MyQuizCard` | Difficulty badge always says "Easy", description is hardcoded text, rating hardcoded 4.8 |
| `/home/your-quizzes` | Edit / See Details no handlers, "Create New Quiz" no handler, top card + Account Overview fully hardcoded, no `updateQuiz` endpoint |
| `/home/history` | Filter buttons static, metrics hardcoded, **Players column shows question count (bug)**, Avg. Accuracy hardcoded 68% |
| `/home/hostQuiz/:id` | Pagination static ("Showing 4 of 42 sessions"), Share Analytics / Re-Play no handlers, "Correct answer" hardcoded 15/15, "Completion Rate" shows avg score |
| Navbar | Search input and bell do nothing; email shown as `{name}@gmail.com` |
| Infra already present | `node-cron` (used for thumbnails at 3 AM), Gemini quiz generator, Pexels→Cloudinary thumbnails, `SavedQuiz` table, React Query |

---

## 1. Data model changes (one Prisma migration)

### 1a. Simplify arenas — arena quizzes become normal `Quiz` rows (recommended)
Replace `ArenaQuiz` with a nullable `arenaId` on `Quiz`. Reason: hosting (websocket `send-quiz` → `createHostedQuizEntry(quiz.id)`), the quiz detail page, history, saved quizzes and search all key off `Quiz.id`. Keeping a parallel `ArenaQuiz` table would mean duplicating every one of those paths.

```prisma
model User {
  ...
  role          Role            @default(user)   // `system` user owns generated arena quizzes
  notifications Notification[]
  quizRatings   QuizRating[]
}

model Arena {
  id          String   @id @default(uuid())
  title       String
  description String
  thumbnail   String?
  weekKey     String   // e.g. "2026-W49" — idempotency for the cron
  slot        Int      // 0,1,2 inside the week
  quizzes     Quiz[]
  createdAt   DateTime @default(now())
  @@unique([weekKey, slot])
}

model Quiz {
  ...
  arenaId   String?
  arena     Arena?   @relation(fields: [arenaId], references: [id], onDelete: SetNull)
  ratings   QuizRating[]
  @@index([arenaId])
  @@index([difficulty, createdAt])
}

model HostedQuizzes {
  ...
  status          SessionStatus @default(live)  // live | ended   (powers "Live Now")
  endedAt         DateTime?
  totalPoints     Int?          // snapshot so editing a quiz later doesn't rewrite old results
  totalQuestions  Int?
  shareToken      String?       @unique         // public analytics link
  @@index([hostId, start_date])
}

model QuizPlayer {
  ...
  correctAnswers Int @default(0)               // replaces hardcoded 15/15
}

model QuizRating {              // only if we keep "Highest Rated" (see open question 3)
  id      String @id @default(uuid())
  quizId  String
  userId  String
  value   Int    // 1..5
  @@unique([quizId, userId])
}

model Notification {
  id        String           @id @default(uuid())
  userId    String
  type      NotificationType // ARENA_DROP, LEAGUE_CHANGE, QUIZ_HOSTED, QUIZ_SAVED, SESSION_RESULTS
  title     String
  body      String
  link      String?          // in-app route to open on click
  read      Boolean          @default(false)
  createdAt DateTime         @default(now())
  @@index([userId, read, createdAt])
}
```
Also: drop `ArenaQuiz`, `Question.arenaQuizId`, `HostedQuizzes.arenaQuizId`; add `@@unique([userId, quizId])` on `SavedQuiz` (prevents double-save).

Seed: one `system` user ("QuizArena") that owns arena quizzes, created idempotently on server start.

---

## 2. Automatic content (cron jobs in `httpServer`)

### 2a. Weekly Featured Arenas — `arenaGenerator.ts` rewrite
- **Schedule:** `cron.schedule("0 2 * * 1")` — Monday 02:00. Also run once on boot if the current `weekKey` has no arenas (covers server downtime).
- **Steps:**
  1. Load last ~8 weeks of arena titles and pass them into the Gemini prompt as "do NOT reuse" (current prompt claims freshness but has no memory; also raise temperature from 0.1 → ~0.8 for variety).
  2. `cleanJson` + zod-validate the 3 arenas.
  3. Thumbnail per arena (existing `quizImageGenerator`).
  4. For each arena × {easy 10q, medium 8q, hard 5q}: `quizGenerator` → validate with `quizFormValidation` → `createNewQuiz({ userId: systemUser, arenaId })` → thumbnail. **Await everything properly** (fix the `flatMap` bug), with per-quiz retry (×2) so one bad Gemini response doesn't kill the batch.
  5. Write everything inside `upsert` on `[weekKey, slot]` so a crash/restart never duplicates.
  6. Fan-out notification `ARENA_DROP` to all users ("3 new arenas are live").
- **Cost per week:** 1 + 9 Gemini calls, 12 Pexels/Cloudinary uploads.
- Old arenas are **kept** (archive for "View All"); only the current week is "featured".

### 2b. Leagues — derived, recomputed nightly
Leagues are tiers over the same creator score used for Global Rank (section 4), so they need no manual setup:

| League | Score |
|---|---|
| Bronze | 0–49 |
| Silver | 50–149 |
| Gold | 150–399 |
| Platinum | 400–899 |
| Diamond | 900+ |

Nightly job (piggy-back on the existing 03:00 cron): compute each user's league, compare to stored `User.league`, and send `LEAGUE_CHANGE` notification on promotion/demotion. (Thresholds are config constants — easy to tune.)

### 2c. Session lifecycle (websocket server)
- On game end: set `HostedQuizzes.status = ended`, `endedAt`, snapshot `totalPoints/totalQuestions`, persist `correctAnswers` per player (track `user.correct++` next to `user.score += points` in `GameManager.ts`).
- On host disconnect without end: mark `ended` after the existing reconnect window.
- Nightly safety sweep: any `live` session older than 6h → `ended`.
- On end: `SESSION_RESULTS` notification to host; `QUIZ_HOSTED` to the quiz creator if it's not the host.

---

## 3. API (all under `/api/v1`, auth-protected unless noted)

Shared list contract: `?page=1&limit=12&...` → `{ data, meta: { page, limit, total, totalPages } }`.

| Endpoint | Purpose |
|---|---|
| `GET /quiz/library?difficulty=all\|easy\|medium\|hard&sort=popular\|newest\|rated&page&limit&q=` | Home library. `popular` = sum of players across sessions (raw SQL/`groupBy`), `newest` = `createdAt desc`. Returns `isSaved` per quiz for the current user. Excludes arena quizzes (they live in arenas). |
| `GET /quiz/search?q=&limit=5` | Navbar search: title/description `ILIKE` (add `pg_trgm` index later if needed). Returns quizzes + arenas. |
| `POST /quiz/:quizId/save` / `DELETE /quiz/:quizId/save` | Bookmark toggle (optimistic update in UI). |
| `GET /quiz/mine?difficulty&sort&page&limit` | Your Quizzes list (same filters). |
| `GET /quiz/mine/latest` | Newest created quiz for the hero card (plays, question count, `updatedAt`). |
| `PUT /quiz/:quizId` | Edit quiz. Ownership check (403 otherwise), zod validate, transaction: update meta + delete/recreate questions. Re-generate thumbnail only if title changed. |
| `DELETE /quiz/:quizId` | For the ⋮ menu on the hero card (owner only). |
| `GET /user/overview` | `{ totalQuizzes, totalHosted, uniquePlayers, score, globalRank, totalUsers, league }`. |
| `GET /quiz/hosted?range=all\|7d\|30d\|90d&from&to&page&limit` | History table, paginated + date filter. Each row includes real `playersCount` and `avgAccuracy`. |
| `GET /quiz/hosted/metrics?range=` | History top cards: total sessions, total players, avg accuracy, live-now count (`status = live`). |
| `GET /quiz/hosted/:id?page&limit` | Host result page; leaderboard paginated **server-side** with rank computed over the full set. Ownership check (today anyone with the id can read it). |
| `POST /quiz/hosted/:id/share` | Creates/returns `shareToken`. |
| `GET /public/results/:shareToken` *(no auth)* | Read-only analytics for the share link. |
| `GET /arena/featured` | Current week's 3 arenas with their 3 quiz ids/difficulties. |
| `GET /arena?page&limit` | All arenas (archive) for "View All". |
| `GET /arena/:arenaId` | Arena detail. |
| `GET /quiz/quick-play` | Returns one random playable quiz (current arenas first, else library). |
| `GET /league` / `GET /league/leaderboard?league=&page` | My league + tier leaderboard. |
| `GET /notifications?cursor` · `GET /notifications/unread-count` · `PATCH /notifications/:id/read` · `PATCH /notifications/read-all` | Bell. |

---

## 4. Global Rank formula

```
score = quizzesCreated × 10  +  sessionsHosted × 5
```
- Arena quizzes (system user) are excluded.
- Optional anti-farming: only count hosted sessions that had ≥ 1 player, and cap 5 counted sessions per quiz per day.
- Rank computed in one query with a window function:
  ```sql
  SELECT id, score, RANK() OVER (ORDER BY score DESC, created_first ASC) AS rank FROM (...)
  ```
  Tie-break = whoever reached the score first (earliest account). Fine at current scale; if users grow, cache rank in a nightly `UserStats` table (same cron as leagues).

"Unique Players": players are anonymous with a per-session uuid, so true uniqueness isn't possible. Plan: `COUNT(DISTINCT lower(fullName))` across your sessions, labelled the same in UI.

---

## 5. Frontend work (UI stays identical; only wiring)

### Shared
- `components/Pagination.tsx` — extracted from the existing HostQuiz pagination bar (same classes), with prev/next disabled states and ellipsis for many pages; "Showing X–Y of Z".
- `components/DifficultyTabs.tsx` + `SortSelect` — extracted from the home library header.
- URL is the source of truth for filters: `useSearchParams` (`?difficulty=hard&sort=newest&page=2`) so back button / refresh / sharing keep state. React Query keys include the params; `placeholderData: keepPreviousData` to avoid flashing skeletons between pages.
- Fix `QuizCard` / `MyQuizCard`: real difficulty label, real description, bookmark filled when `isSaved`, wire Edit/See Details callbacks.

### `/home`
- **Start Quick Play** → `GET /quiz/quick-play` → `setQuiz()` → `/home/themes` (existing host flow; user only picks a theme).
- **View Leagues** → new `/home/leagues` page.
- **Featured Arenas** → `GET /arena/featured`, render the 3 existing card styles in order (pink / secondary / pink) with real data. **Play Arena** → difficulty picker (small popover with Easy/Medium/Hard) → `/home/quiz/:quizId`. **View All** → new `/home/arenas` page (grid of the same card style + pagination).
- **Library**: tabs, sort, bookmark (optimistic + invalidate `savedQuizzes`), pagination.
- Empty states ("No hard quizzes yet").

### `/home/your-quizzes`
- Top card ← `GET /quiz/mine/latest`: title, description, thumbnail, "Updated 2h ago" (relative time), Plays, Questions. Host Session → `setQuiz` → themes. Pencil → edit. ⋮ → menu with Delete (confirm dialog).
- Account Overview ← `GET /user/overview`.
- Quick Actions: **Public Profile** → copy profile link (see open question 4); **Quick Game** → same as Quick Play but restricted to your quizzes.
- Create New Quiz → `/home/create-quiz`.
- **Edit** → `/home/edit-quiz/:quizId`: reuse `QuizCreation` with prefilled state from `GET /quiz/getQuiz/:id`, submit to `PUT`. Invalidate `myQuizzes`, `Quizzes`, `[id,"quiz"]`.
- **See Details** → `/home/quiz/:quizId`.
- Filters + pagination identical to home.

### `/home/history`
- Date filter: "Last 30 Days" button becomes a dropdown (same button style): All time / Last 7 / 30 / 90 days / Custom range. "All Sessions" resets.
- Metrics cards ← `/hosted/metrics` (respect the selected range).
- Fix Players column + real Avg. Accuracy bar width. Pagination under table.

### `/home/hostQuiz/:id`
- Leaderboard pagination (10/page) with correct "Showing X–Y of Z players"; rank badges stay global (rank 11 on page 2 still shows 11).
- Real "Correct answer" (`correctAnswers/totalQuestions`), fix "Completion Rate" (players who answered all questions ÷ total).
- **Share Analytics** → `POST /share` → `navigator.share` if available, else copy link + success toast. Public page `/results/:shareToken` (outside auth) renders the same layout read-only.
- **Re-Play** → load quiz by `quizid` → `setQuiz` → `/home/themes`.

### Navbar
- **Search**: debounced (300 ms) dropdown under the input with quizzes + arenas, keyboard nav (↑/↓/Enter/Esc), "See all results" → `/home?q=...` which filters the library.
- **Bell**: unread dot only when `unreadCount > 0` (poll every 60 s with React Query; refetch on window focus). Dropdown list, click → mark read + navigate to `link`. "Mark all as read".
- Show real email from auth store instead of `{name}@gmail.com`.

---

## 6. Build order (each step is shippable on its own)

1. **Schema + migration + system user seed** (arena simplification, new columns, Notification, SavedQuiz unique).
2. **Pagination/filter foundation**: shared list contract on backend, `Pagination` + tabs components, `useSearchParams` hooks.
3. **Home library**: difficulty/sort/save/pagination + card fixes.
4. **Your Quizzes**: overview + rank, latest card, Edit (PUT + edit page), See Details, delete, filters/pagination.
5. **Websocket persistence**: `correctAnswers`, session `status/endedAt`, point snapshots.
6. **History**: date filter, metrics, pagination, column fixes.
7. **Host result page**: leaderboard pagination, Re-Play, Share Analytics + public page.
8. **Arenas**: generator rewrite + weekly cron + featured/all endpoints + UI + Quick Play.
9. **Leagues**: tiers, nightly job, leagues page.
10. **Search + Notifications** (notifications last because arenas/leagues/sessions all emit into it).

Verification per step: `pnpm check-types`, run web + http + ws locally, click through the affected route in the browser, host one real game end-to-end after step 5.

---

## 7. Open questions (need your call before building)

1. **Arena schema** — OK to drop `ArenaQuiz` and make arena quizzes normal `Quiz` rows with `arenaId` (recommended), or keep the separate table?
2. **Leagues meaning** — creator tiers by score (proposed), or something else (e.g. weekly competition reset)?
3. **"Highest Rated" sort** — add a 1–5 star rating (needs a small rating control on the quiz page), or replace it with something we can compute (e.g. "Most Questions" / "Hardest by accuracy")?
4. **Public Profile** quick action — build a public `/u/:username` library page, or leave it out for now?
5. **Rank weights** — `created × 10 + hosted × 5` OK?
