# Load test

Finds how many people can use the app at once before it slows down.

```
npm run test:load
```

You need [k6](https://k6.io) and Docker running. It builds the app, starts a throwaway database and Redis, adds
test users, then raises the number of people step by step until a step fails. A step passes when 95% of
requests finish within 1 second and fewer than 1% fail.

Each simulated person opens Today, Board and Emails, reads each for 5 to 15 seconds, and keeps the live updates
connection open. Company search and resume upload have their own test, below. AI drafts and sending email are not covered.

It never touches the live site or database: every setting found in your `.env` files is blanked first, and k6
refuses any address that isn't local. It does replace `.next` with a build that has no keys, so run
`npm run build` again before `npm start`.

| Setting | Default | Meaning |
|---|---|---|
| `LEVELS` | `50,100,200,400,800,1200,1600,2000` | People at each step |
| `DURATION` | `45s` | Length of each step. The first 15 seconds are warm-up and don't count |
| `LOAD_DB_CPUS` | `0.25` | Database CPU. 0.25 matches Neon's smallest size |
| `SERVERS` | `1` | Copies of the app. Vercel adds copies by itself under load |
| `SKIP_BUILD` | off | Set to `1` to reuse the build from the last load test |
| `SERVER_NODE_ARGS` | none | Extra Node flags for the app, such as `--inspect` |

## Company search and resume upload

These run as background jobs, so they have their own test:

```
node load/jobs.mjs
```

Run `npm run test:load` or `npm run build` once first. The test uses the real app, a throwaway database and a local
Inngest. OpenAI, Tavily, ImageKit and company websites are faked with the delays in `timings.json`.

| Setting | Default | Meaning |
|---|---|---|
| `SEARCHES`, `RESUMES` | `20` | How many to start at the same time |
| `DB_DELAY_MS` | `0` | Extra time per database query, to copy a database in another region |
| `JOBS_REAL` | off | Set to `1` to really call OpenAI, Tavily and company websites. **This costs credits** |
| `COMPANIES` | none | Company names to search, separated by commas. Use with `JOBS_REAL=1` |
| `DETAILS` | off | Set to `1` to print every step and outside call |
