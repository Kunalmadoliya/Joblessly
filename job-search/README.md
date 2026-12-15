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
- `lib/billing/` holds the plans, the atomic daily quota, Razorpay signature checks and idempotent fulfilment.
- `lib/admin.ts` and `/admin` show users, revenue, sends and queue health, and let admins change a user's plan.

## Plans

- Free: 10 emails a day.
- Pro: ₹200 for 100 emails over a 30-day pass.
- Lifetime: ₹1,500 once, with fair use of 300 emails a day to keep Gmail accounts safe.

Only sent emails count.

## Before going public

Gmail read access (`gmail.modify`) is a restricted Google scope. Up to 100 test users work without verification; a public launch needs Google OAuth verification and a CASA security assessment.
