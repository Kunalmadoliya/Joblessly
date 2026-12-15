# Joblessly

Stop applying. Start calling.

Joblessly is for freshers, college students, freelancers and career switchers who want to reach the people who hire instead of waiting in a portal queue. Type a company name, and Joblessly:

1. finds the official website and reads its public pages;
2. collects every published phone number and email, with the page it came from;
3. guesses hiring addresses (hr@, careers@, jobs@, info@) and keeps only the domains with a working mail server;
4. writes a short company brief and a first email from your profile;
5. sends from your own Gmail and tracks follow-ups;
6. sorts replies from companies and archives the noise, moving your board for you.

Calls that go unanswered get a call-back reminder: pick 15 minutes, an hour, three hours or tomorrow at 10 am, and Joblessly pops up with the number when it's time.

## Stack

Next.js 16 (App Router, Cache Components), TypeScript, Tailwind 4, Postgres 17 with pgvector, Drizzle ORM, zod, Better Auth, TanStack Query, Form and Table, BullMQ with Redis for queues and pub/sub, OpenAI, Razorpay and the Gmail API.

## Run it locally

```bash
docker compose up -d
cp .env.example .env.local
npm install
npm run db:migrate
npm run dev
npm run worker
```

Postgres runs on port 5433 and Redis on 6380. Run the worker in a second terminal: it crawls, sends, sorts the inbox, fires call-back reminders and runs the schedule.

Search, crawling, the board, call-backs and Excel import work without any keys. Each key turns on one more feature:

| Variable | Turns on |
|---|---|
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in, sending from Gmail and inbox sorting. Redirect URI: `http://localhost:3000/api/auth/callback/google`. Enable the Gmail API in the Google Cloud project. |
| `OPENAI_API_KEY` | Domain guessing, company briefs, email drafts and AI mail sorting |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Checkout. Start with test keys. |
| `RAZORPAY_WEBHOOK_SECRET` | Webhook backup at `/api/billing/webhook` for `payment.captured`, `order.paid` and `payment.failed` |
| `ADMIN_EMAILS` | Comma-separated emails that can open `/admin` |
| `NEXT_PUBLIC_APP_URL` | The public URL used in share links, the sitemap and OG images |

## How it fits together

```
Browser ──(TanStack Query)──► Route handlers (/api/*) ──► Postgres (Drizzle)
   ▲                                │
   │ SSE /api/events                └─► BullMQ queues ──► worker/ ──► crawl · send · inbox · callbacks · maintenance
   └──────── Redis pub/sub ◄────────────────────────────────┘
```

- `lib/db/schema.ts` holds every table; `lib/validators.ts` holds the zod schemas shared by the API and forms.
- `lib/crawler/` handles domain resolution, SSRF-safe fetching, robots.txt and contact extraction.
- `lib/mail/classify.ts` sorts the inbox in layers: Gmail labels, your own records, header rules, then AI with your corrections as examples through pgvector.
- `lib/callbacks.ts` and `worker/callbacks.ts` schedule call-back reminders as delayed jobs and push them to the browser.
- `lib/billing/` holds the plans, atomic credit meters, Razorpay signature checks and idempotent fulfilment.
- `lib/admin.ts` and `/admin` show users, revenue, sends and queue health, and let admins change a user's plan.

## Memory

Drafts remember the user in `user_memories` (Postgres + pgvector, no extra service). Facts come from the uploaded resume, notes typed into a draft, and how companies replied. Each draft recalls the 8 facts closest to that company. Users see and delete every memory under Profile.

## Admin

`/admin` (emails in `ADMIN_EMAILS`) shows 30-day charts of signups, searches, emails and AI uses, and per-user usage. Admins can add extra credits on top of a plan, give Pro or Lifetime, and block or unblock a user. Blocking signs them out and refuses sign-in.

## Plans

Credits come in three kinds: company searches, emails, and AI uses (drafts and web searches). Seeing phone numbers is always free.

- Free: 10 company searches, 3 emails and 5 AI uses, refilled every 3 days. Uploads of up to 10 rows.
- Pro (recharge): ₹200 for 300 searches, 100 emails and 150 AI uses over 30 days. Uploads of up to 300 rows.
- Lifetime: ₹1,500 once. 100 searches, 300 emails and 100 AI uses a day.

Only sent emails count.

## Deploy

Joblessly runs as two pieces: the Next.js app on Vercel, and the worker on any host that keeps a Node process running. The worker does the crawling, sending, inbox sorting and call-back reminders, so searches stay queued until it is up.

### 1. Database and Redis

- **Postgres with pgvector**, for example Neon or Supabase. Use the pooled connection string for `DATABASE_URL`. The first migration enables the `vector` extension.
- **Redis over TCP**, for example Upstash (`rediss://` URL) or Redis Cloud. BullMQ needs a real Redis connection, not the REST API.

Run the migrations once from your machine against the production database:

```bash
DATABASE_URL="postgres://…" npm run db:migrate
```

### 2. Web app on Vercel

1. Import `Kunalmadoliya/Joblessly` in Vercel.
2. Set **Root Directory** to `job-search`. The framework is detected as Next.js.
3. Add the environment variables below, then deploy.

| Variable | Value |
|---|---|
| `DATABASE_URL` | Pooled Postgres URL |
| `REDIS_URL` | `rediss://…` |
| `BETTER_AUTH_SECRET` | `openssl rand -base64 32` |
| `NEXT_PUBLIC_APP_URL` | `https://your-domain` |
| `BETTER_AUTH_URL` | `https://your-domain` (optional; defaults to the Vercel production URL) |
| `ADMIN_EMAILS` | Your email |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional, for Google sign-in and Gmail |
| `OPENAI_API_KEY` | Optional, for briefs and drafts |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_WEBHOOK_SECRET` | Optional, for payments |

After the first deploy:

- Add `https://your-domain/api/auth/callback/google` as an authorized redirect URI in Google Cloud.
- Point the Razorpay webhook at `https://your-domain/api/billing/webhook`.

### 3. Worker

Create a Node service on Railway, Render or Fly from the same repository:

- Root directory: `job-search`
- Build command: `npm ci`
- Start command: `npm run worker:start`
- Environment: the same variables as Vercel

One worker instance is enough to start. Add more if crawls start to queue up.

## Before going public

Gmail read access (`gmail.modify`) is a restricted Google scope. Up to 100 test users work without verification; a public launch needs Google OAuth verification and a CASA security assessment.
