# PulseBoard — uptime monitoring & incident tracking (MERN)

**PulseBoard checks your websites and APIs on a schedule, records response times, and opens an incident the moment something goes down — then closes it automatically when it recovers.**

> **Live demo: https://pulseboard-taupe.vercel.app** · API health: https://pulseboard-api-ztfo.onrender.com/api/health
>
> Demo login: `demo@pulseboard.dev` / `demo12345` (or create your own account).
> The API runs on Render's free tier and sleeps when idle, so the **first request can take ~50 seconds** while it wakes up.

![Dashboard](docs/screenshots/dashboard.png)

## The problem

Small teams and solo developers often find out their site is down from an angry user. Commercial monitoring tools are either paid or overkill. PulseBoard is a self-hostable monitor that answers three questions at a glance:

1. **Is everything up right now?**
2. **How fast is it responding?**
3. **When did it break, for how long, and why?**

## Features

- **Accounts** — register / log in with JWT; every user sees only their own monitors (enforced on every query, tested).
- **Monitors** — add any `http(s)` URL with a name, method (`GET`/`HEAD`), check interval (30 s – 15 min) and timeout.
- **Automatic checks** — a background scheduler in the API checks each due monitor, measures latency and stores the result.
- **Incidents** — the first failed check opens an incident with its cause (`HTTP 503`, `Timed out after 10000 ms`, `ENOTFOUND`…); the first successful check resolves it and records the outage duration.
- **Dashboard** — live status of all monitors, 24 h uptime %, average response time, and a banner for ongoing incidents. Refreshes every 15 s.
- **Monitor detail** — 24 h response-time chart with failures marked, a status-page style bar of recent checks, incident history, plus **Check now**, **Pause/Resume**, **Edit** and **Delete**.
- **Validation & errors** — every input is validated on the server (zod) with per-field messages shown in the form; all API errors return a consistent `{ error, details? }` JSON shape.
- **Security** — bcrypt password hashing, rate-limited auth routes, Helmet headers, CORS allow-list, JSON body size limit, and **SSRF protection**: the checker refuses URLs that resolve to private/internal addresses (e.g. the cloud metadata endpoint `169.254.169.254`) and does not follow redirects.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, React Router 7, Recharts, Vite, plain CSS |
| Backend | Node.js 22, Express 5, Zod, JSON Web Tokens, bcrypt |
| Database | MongoDB (Atlas) with Mongoose 9 |
| Testing | Node's built-in test runner, Supertest, mongodb-memory-server (real MongoDB in memory) |
| Deployment | Render (API), Vercel (frontend), MongoDB Atlas |

## Architecture

```mermaid
flowchart LR
  UI[React SPA] -- REST + JWT --> API[Express API]
  API --> DB[(MongoDB)]
  S[Scheduler<br/>every 10 s] -- due monitors --> C[Checker]
  C -- HTTP request --> T((Target sites))
  C -- check result,<br/>open/resolve incident --> DB
  S -. runs inside .- API
```

```
server/
  src/
    config/env.js            env vars, validated at startup
    models/                  User, Monitor, Check (TTL 7 days), Incident
    validators/schemas.js    zod request schemas
    middleware/              auth (JWT), validate (zod), error handler
    controllers/             request handlers - thin, call services
    routes/                  URL -> middleware -> controller
    services/
      checker.js             performs one HTTP check, records result, opens/resolves incidents
      scheduler.js           finds due monitors and claims them atomically
      urlGuard.js            SSRF protection
      stats.js               24 h uptime / latency aggregation
    app.js / server.js       app factory (used by tests) / process entry
  tests/                     API, checker, scheduler and SSRF tests
client/
  src/
    api.js                   fetch wrapper: token, JSON, error normalisation
    auth/AuthContext.jsx     session state
    hooks/usePolling.js      live-refresh hook
    pages/                   AuthPage, Dashboard, MonitorDetail
    components/              MonitorForm, LatencyChart, StatusBadge, Modal…
```

### Data model

| Collection | Key fields | Notes |
| --- | --- | --- |
| `users` | name, email (unique), passwordHash | hash is never returned by the API |
| `monitors` | owner, name, url, method, intervalSec, timeoutMs, isPaused, status, lastCheckedAt, nextCheckAt | latest state is stored on the monitor so the dashboard never scans history |
| `checks` | monitor, ok, statusCode, responseMs, error, createdAt | **TTL index** deletes checks after 7 days to bound storage |
| `incidents` | monitor, owner, cause, startedAt, resolvedAt | **partial unique index**: the database guarantees at most one open incident per monitor |

### Design decisions worth calling out

- **Atomic scheduling.** The scheduler claims a monitor with `findOneAndUpdate({ nextCheckAt <= now }, { nextCheckAt: now + interval })`. If two ticks — or two server instances — overlap, only one gets the document, so a site is never checked twice. A test runs two schedulers concurrently to prove it.
- **The database enforces the incident rule.** Instead of "read status, then decide", a failed check always tries to insert an incident; the partial unique index rejects a second open one. No race conditions.
- **Thin controllers, fat services.** HTTP concerns live in controllers; checking/scheduling logic lives in services and is tested without HTTP.
- **Express 5** forwards errors from `async` handlers automatically, so there are no try/catch wrappers in controllers — everything flows to one error handler.

## API

All routes except auth require `Authorization: Bearer <token>`.

| Method | Route | Description |
| --- | --- | --- |
| POST | `/api/auth/register` | Create account → `{ token, user }` |
| POST | `/api/auth/login` | Log in → `{ token, user }` |
| GET | `/api/auth/me` | Current user |
| GET | `/api/monitors` | List monitors with 24 h stats |
| POST | `/api/monitors` | Create monitor |
| GET | `/api/monitors/:id` | Monitor with 24 h stats |
| PATCH | `/api/monitors/:id` | Update any subset of fields, incl. `isPaused` |
| DELETE | `/api/monitors/:id` | Delete monitor and its history |
| GET | `/api/monitors/:id/checks?hours=24` | Raw checks (max 24 h) |
| GET | `/api/monitors/:id/incidents` | Incident history |
| POST | `/api/monitors/:id/check` | Run a check immediately |
| GET | `/api/incidents?status=open` | Recent / ongoing incidents across all monitors |
| GET | `/api/health` | Liveness + DB connection state |

Errors: `400` validation (with `details[]`), `401` not logged in, `404` not found **or not yours**, `409` conflict, `429` too many auth attempts, `500` (message hidden, logged server-side).

## Setup & running locally

**Prerequisites:** Node.js 22+, and a MongoDB connection string (free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster, or a local `mongod`).

```bash
git clone https://github.com/Yashpatil25/pulseboard.git
cd pulseboard

# 1. API
cd server
npm install
cp .env.example .env        # then set MONGODB_URI and JWT_SECRET
npm run dev                 # http://localhost:5000

# 2. Frontend (new terminal)
cd client
npm install
npm run dev                 # http://localhost:5173 (proxies /api to :5000)
```

Open http://localhost:5173, create an account, and add a monitor such as `https://example.com`. To see an incident, add `https://httpbin.org/status/503`.

> Monitoring `localhost` targets is blocked by the SSRF guard. Set `ALLOW_PRIVATE_TARGETS=true` in `server/.env` for local experiments only.

## Testing

```bash
cd server
npm test
```

29 automated tests run against a **real in-memory MongoDB** (no mocks) and a local HTTP target server:

| Suite | What it proves |
| --- | --- |
| Auth API | registration, normalised emails, duplicate → 409, per-field validation, login, no user enumeration, token protection, malformed JSON → 400 |
| Monitors API | defaults, URL/protocol/interval validation, **cross-user isolation** (404 on others' monitors), partial PATCH doesn't reset fields, pause closes incidents, cascade delete, 24 h uptime/latency maths, 404s |
| Incidents API | **cross-user isolation** (exact list per user), `?status=open` filter, newest first, login required |
| Checker & scheduler | 2xx = up, 5xx = down, timeouts, connection refused, one incident per outage + auto-resolve, results ignored if paused mid-check, **two concurrent schedulers check a monitor exactly once**, "check now" endpoint |
| SSRF guard | private/loopback/link-local/IPv4-mapped IPv6 blocked, public IPs allowed, `localhost` resolved and blocked |

Manual end-to-end testing was done through the UI against real targets (Google, Cloudflare, Wikipedia, example.com, httpbin 503), both locally and on the deployed stack (Vercel → Render → Atlas), including sign-up, "check now", incident opening and the SSRF guard in production.

**A real-world finding:** a monitor on `https://api.github.com` every 30 s dropped to ~76% uptime after about 20 minutes. GitHub allows 60 unauthenticated requests per hour and started answering `403`. PulseBoard reported it correctly as an outage, but it shows that check intervals must respect the target's rate limits. That's why the demo uses targets without strict limits.

### Bugs found and fixed during testing

- **Unhelpful "fetch failed" errors.** Node's `fetch` hides the real reason (e.g. `ECONNREFUSED`, `bad port`) inside `err.cause`, so failed checks showed a useless message. The checker now reports the underlying cause.
- **Chart contradicted the stats.** For a monitor returning `HTTP 503`, the tile showed ~1000 ms average response but the chart was empty: it dropped every failed check, even ones that got a response. Failed checks are now plotted at their real latency as red dots (on the baseline only for timeouts/connection errors). Found by reviewing the UI screenshots.
- **Doubled URL prefix (found in live testing).** The URL box started pre-filled with `https://`, so pasting a full link produced `https://https://www.wikipedia.org`. The server rejected it safely ("hostname could not be resolved"), but it was confusing. The box now starts empty, and the form cleans pasted URLs (removes a duplicated scheme, adds `https://` when it is missing).
- **Wrong test assumption.** The first "connection refused" test used port 1, which `fetch` blocks by specification (`bad port`) before connecting. The test now uses a port that was just opened and closed, so it really exercises `ECONNREFUSED`.

Pitfall avoided by design (and locked in by a test): sharing one zod schema with `.default()` values between create and update would make `PATCH { name }` silently reset the interval to 60 s, so defaults live only in the create schema.

## Screenshots

| | |
| --- | --- |
| ![Monitor detail](docs/screenshots/monitor-detail.png) | ![Incident](docs/screenshots/monitor-down.png) |
| ![Add monitor validation](docs/screenshots/add-monitor.png) | ![Login](docs/screenshots/login.png) |

## AI development experience — Code0

I used **Code0 (CodeZero AI IDE by Frigga Labs)** in VS Code for the tasks below. For each one I checked its output against the code and tests myself rather than accepting it as-is.

### 1. Understanding the scheduling logic (code explanation)

- **Asked:** "Explain how a check flows through this app from the scheduler to the database. Why does `scheduler.js` use `findOneAndUpdate` before running a check?"
- **What Code0 did:** searched the repo for `findOneAndUpdate` and `startScheduler`, read the scheduler, checker and all four models, then traced the full path: timer → due-monitor query (and the `{ isPaused, nextCheckAt }` index behind it) → atomic claim → HTTP check → writes to `monitors`, `checks` and `incidents`. It explained the claim as a lock without a lock collection. It also gave two points I hadn't put into words: claiming *before* the request keeps the race window to one database round trip instead of the whole timeout (up to 30 s), and a crash after claiming skips a check but never duplicates one.
- **What I verified:** every claim matched `scheduler.js` and `checker.js`. Code0 said it had not opened the concurrency test, so I did: `checker.test.js` runs `runDueChecks` twice in parallel and asserts exactly one check is stored. I also noticed something it missed: the **Check now** endpoint calls `checkMonitor` directly, without the claim. A manual check can therefore coincide with a scheduled one (harmless, one extra check row, and intended because the user asked for it).

### 2. Writing missing tests (testing)

- **Asked:** "Write node:test + supertest tests for GET /api/incidents in server/tests, following the style of monitors.test.js: owner isolation (user B must not see user A's incidents) and the status=open filter."
- **What Code0 did:** handed the draft to a test-writer helper while it read the controller, route and existing tests itself, then checked the draft against the real behaviour before writing `server/tests/incidents.test.js`. It produced 3 tests: owner isolation (compares the exact list each user gets back, so a leak in either direction fails), `?status=open` with newest-first ordering, and 401 without a token. It also flagged a real limitation: the unfiltered list is capped at 20 and sorted by start time, so an old incident that is still open can drop off it. The dashboard banner uses `?status=open`, so it is not affected.
- **What I verified:** ran the suite: **29/29 passing**. Then I broke the code on purpose by removing `owner: req.userId` from `incident.controller.js`. The isolation test failed: Alice received 2 incidents, her own and Bob's. The other 28 tests still passed, which showed this test was the only guard on that leak. I restored the code with `git restore` and the suite was green again.
- **Where I had to step in:** Code0 started `npm test` from its own terminal, which lacked my `MONGOMS_DOWNLOAD_DIR` setting, so the in-memory MongoDB began downloading 881 MB to the wrong drive. I stopped it, deleted the partial download and ran the tests myself with the variable set. The lesson: review commands an AI agent runs on your machine, not just the code it writes.

### 3. Removing duplicated UI code (refactoring)

- **Asked:** "Extract the duplicated Tile component from client/src/pages/Dashboard.jsx and MonitorDetail.jsx into client/src/components/Tile.jsx, supporting both the `tone` and `sub` props, and use it in both pages. Don't run any commands; I'll run the build myself." (After Task 2, I kept command execution on my side.)
- **What Code0 did:** found both copies. They had drifted apart: the Dashboard version had `tone` (green/red numbers), and the MonitorDetail version had `sub` (the "every 30s" line). It merged them into one default-exported `Tile` with both props, deleted the local copies and added the imports. Every place that uses `Tile` stayed unchanged. It also pointed out one side effect: tiles without a `tone` now get the class `"card tile "` with a trailing space, which browsers ignore.
- **What I verified:** read the diff (19 lines removed, one 10-line component added), ran `npm run build` (success) and compared both pages in the browser with the earlier screenshots: the coloured Up/Down tiles and the "every 30s" line render exactly as before.
- **Where Code0 was wrong:** its summary said the Task 2 tests "still haven't run", because it remembered its own interrupted run. By then I had already run them myself (29/29). An AI's status report is only as current as what it saw.

### 4. Fixing the bundle-size warning (performance)

- **Asked:** "The Vite build warns about a 707 kB chunk, mostly from Recharts. Lazy-load the MonitorDetail page with React.lazy and Suspense so Recharts only loads when a monitor page is opened. Don't run any commands; I'll run the build myself."
- **What Code0 did:** first confirmed that the change would work: Recharts is imported only by `LatencyChart`, which only `MonitorDetail` uses. Then it changed one file, `App.jsx`: `MonitorDetail` became `lazy(() => import(...))` and its route was wrapped in `<Suspense>` with the app's existing "Loading…" style. It also warned that nothing catches a failed chunk download, for example in a tab left open during a redeploy.
- **What I verified (measured):**

  | Build | Main JS chunk | gzip | Warning |
  | --- | --- | --- | --- |
  | Before | 707.55 kB | 209.19 kB | yes (> 500 kB) |
  | After | **272.77 kB** | **86.84 kB** | none |

  The dashboard and login now download ~59% less JavaScript. Recharts moved into a 436 kB `MonitorDetail` chunk, which is fetched only when a monitor page is opened. The UI smoke test (login → dashboard → monitor page waits for the chart to render) still passes.
- **Checking Code0's warning:** I tested it against the live site. Because of the SPA rewrite in `vercel.json`, a request for a chunk that no longer exists returns `index.html` with status 200 instead of a 404. A tab opened before a redeploy would therefore fail to load the monitor page, so the risk is real.

## Known limitations

- **Single-region checks.** Checks run from wherever the API is hosted, so a regional network issue can look like an outage. Production tools confirm failures from several locations.
- **One failure opens an incident.** There's no "N consecutive failures" threshold yet, so a single blip creates a short incident.
- **No notifications.** Incidents are shown in the UI only; email/Slack/webhook alerts would be the next feature.
- **Free hosting sleeps.** Render's free tier stops the API after ~15 min without traffic, which also pauses the scheduler until the next request wakes it, so the live demo's charts have gaps. A paid instance (or a separate always-on worker) fixes this.
- **DNS rebinding.** The SSRF guard resolves the host before the request, but `fetch` resolves again; a malicious DNS server could return a different address the second time. Pinning the resolved IP would close this.
- **JWT in localStorage.** Simple and fine for this scope, but an httpOnly cookie would be safer against XSS.
- **Charts are limited to 24 h of raw points.** Longer ranges would need server-side bucketing (`$dateTrunc`).
- No frontend unit tests; the UI was tested manually.
