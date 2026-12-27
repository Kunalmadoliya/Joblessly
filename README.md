# Joblessly: find HR emails and phone numbers for your job search

**Stop applying. Start calling.** Joblessly finds the HR emails and phone numbers a company publishes, helps you write to them from your own Gmail, and reminds you to call back. It is made for freshers, students and career switchers in India.

![Joblessly finds HR emails and phone numbers for any company](.github/banner.png)

**[Try it free at joblessly.kunalmadoliya.me](https://joblessly.kunalmadoliya.me)**

[Why it exists](#why-it-exists) · [What it does](#what-it-does) · [How it works](#how-it-works) · [Pricing](#pricing) · [FAQ](#faq) · [Run it locally](#run-it-locally)

## Why it exists

Job portals and resume filters turn most freshers away before a person reads a word. Referrals need contacts most people don't have. A phone call or a direct email to the right person still works, but finding that person takes hours for every company. Joblessly does the finding.

## What it does

- **HR contact finder.** Type a company name or website and get the phone numbers and HR emails it publishes, with the page each one came from.
- **Honest labels.** Every contact is marked Official, Web or Guessed, with a score, so you know which one to try first.
- **AI cold emails from your resume.** Upload your resume once and pick the job you want. AI writes a short email of 70 to 120 words using only facts from your profile. You edit it and press send.
- **Sent from your Gmail.** Emails go out from your own address with your resume attached, so replies come to your inbox.
- **Call-back reminders.** Nobody picked up? Choose a time and Joblessly reminds you with the number ready to dial.
- **Job search board.** Every company sits in one place: to call, called, awaiting, selected or rejected.
- **Bulk import.** Bring a list of companies from an Excel or CSV file.

## How it works

1. **Search a company.** Joblessly reads its contact, careers, about and team pages. If they list nothing, it searches the web.
2. **Reach a person.** Call the number, or send the email AI drafted for you.
3. **Follow up.** Log the call, set a reminder and move the company along your board.

## Who it's for

- Freshers and final-year students looking for off-campus jobs
- Students looking for internships
- Freelancers looking for clients
- People switching careers

## Pricing

Start free with no card. Passes last 30 days and never renew on their own.

| | Free | Student | Pro | Power |
|---|---|---|---|---|
| Price | ₹0, one time | ₹199 | ₹499 | ₹999 |
| Company searches | 10 | 30 | 80 | 150 |
| AI email drafts | 3 | 15 | 40 | 80 |
| Resume scans | 2 | 5 | 10 | 20 |
| Emails a day | 10 | 30 | 60 | 100 |
| Saved companies | 50 | 200 | 500 | Unlimited |

## FAQ

### How do I find a company's HR email?

Type the company's name. Joblessly reads its public pages and lists every HR email and phone number it finds there.

### What if the company doesn't list one?

Joblessly tries common addresses like `hr@` and `careers@` on the company's domain and keeps them only if that domain receives mail. These are always marked Guessed.

### Does it send emails without asking?

No. You read and edit every draft, and nothing goes out until you press send.

### What happens to my Gmail data?

Your emails stay in Gmail. For mail it sorts, Joblessly keeps only the sender, the subject and a one-line preview. Disconnect Gmail at any time and choose whether to delete that data.

## Built with

Next.js 16, React 19, TypeScript, Tailwind CSS 4, PostgreSQL with pgvector, Drizzle ORM, Redis, Inngest, Better Auth, the Gmail API, OpenAI and Razorpay.

## Run it locally

You need Node.js 20.9 or newer and Docker.

```bash
cd job-search
npm install
docker compose up -d              # PostgreSQL and Redis
cp .env.example .env.local        # then fill in your keys
npm run db:migrate
npm run dev                       # http://localhost:3000
npm run inngest:dev               # background jobs, in a second terminal
```

Before you push:

```bash
npm run typecheck
npm run lint
npm test
```

## License

Proprietary. All rights reserved. This code is not open source. No one may copy, modify, distribute or use it without written permission from the owner.
