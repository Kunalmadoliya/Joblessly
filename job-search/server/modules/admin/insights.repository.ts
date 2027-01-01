import { sql, type SQL } from "drizzle-orm";
import { db } from "@/lib/db";

export const INSIGHT_DAYS = [7, 30, 90] as const;
export type InsightDays = (typeof INSIGHT_DAYS)[number];

export type InsightPoint = { day: string; signups: number; active: number; searches: number; drafts: number; emails: number; revenue: number };
export type Totals = Omit<InsightPoint, "day">;
export type Ranked = { label: string; people: number; times?: number };

/** Midnight in India, this many days before today. */
const istDay = (daysAgo: number) => sql`(date_trunc('day', now() at time zone 'Asia/Kolkata') - make_interval(days => ${daysAgo}::int)) at time zone 'Asia/Kolkata'`;
const istDate = (at: SQL) => sql`(${at} at time zone 'Asia/Kolkata')::date`;
const num = (v: unknown) => Math.max(0, Number(v ?? 0));

/** One row for everything a person did that means they used the app that day. */
const actions = (from: SQL, to: SQL) => sql`
  select user_id, created_at from usage_events where amount > 0 and created_at >= ${from} and created_at < ${to}
  union all select user_id, created_at from activities where kind in ('call', 'note') and created_at >= ${from} and created_at < ${to}
  union all select user_id, sent_at from emails where status = 'sent' and sent_at >= ${from} and sent_at < ${to}`;

async function series(days: InsightDays): Promise<InsightPoint[]> {
  const from = istDay(days - 1);
  const res = await db.execute(sql`
    with d as (select generate_series(${istDate(from)}, (now() at time zone 'Asia/Kolkata')::date, interval '1 day')::date as day),
      joined as (select ${istDate(sql`created_at`)} as day, count(*) as n from "user" where created_at >= ${from} group by 1),
      used as (
        select ${istDate(sql`created_at`)} as day, sum(amount) filter (where meter = 'site') as searches, sum(amount) filter (where meter in ('ai', 'draft')) as drafts
        from usage_events where created_at >= ${from} group by 1
      ),
      sent as (select ${istDate(sql`sent_at`)} as day, count(*) as n from emails where status = 'sent' and sent_at >= ${from} group by 1),
      people as (select ${istDate(sql`created_at`)} as day, count(distinct user_id) as n from (${actions(from, sql`now()`)}) a group by 1),
      paid as (select ${istDate(sql`coalesce(paid_at, created_at)`)} as day, sum(amount_paise) as paise from payments where status = 'paid' and coalesce(paid_at, created_at) >= ${from} group by 1)
    select to_char(d.day, 'YYYY-MM-DD') as day, joined.n as signups, people.n as active, used.searches, used.drafts, sent.n as emails, paid.paise
    from d left join joined using (day) left join used using (day) left join sent using (day) left join people using (day) left join paid using (day)
    order by d.day`);
  return res.rows.map((r) => ({
    day: String(r.day),
    signups: num(r.signups),
    active: num(r.active),
    searches: num(r.searches),
    drafts: num(r.drafts),
    emails: num(r.emails),
    revenue: Math.round(num(r.paise) / 100),
  }));
}

async function totals(from: SQL, to: SQL): Promise<Totals> {
  const res = await db.execute(sql`select
      (select count(*) from "user" where created_at >= ${from} and created_at < ${to}) as signups,
      (select count(distinct user_id) from (${actions(from, to)}) a) as active,
      (select sum(amount) from usage_events where meter = 'site' and created_at >= ${from} and created_at < ${to}) as searches,
      (select sum(amount) from usage_events where meter in ('ai', 'draft') and created_at >= ${from} and created_at < ${to}) as drafts,
      (select count(*) from emails where status = 'sent' and sent_at >= ${from} and sent_at < ${to}) as emails,
      (select sum(amount_paise) from payments where status = 'paid' and coalesce(paid_at, created_at) >= ${from} and coalesce(paid_at, created_at) < ${to}) as paise`);
  const t = res.rows[0];
  return { signups: num(t.signups), active: num(t.active), searches: num(t.searches), drafts: num(t.drafts), emails: num(t.emails), revenue: Math.round(num(t.paise) / 100) };
}

/** How far the people who joined in this period have got since. */
async function steps(from: SQL): Promise<Ranked[]> {
  const res = await db.execute(sql`
    with who as (select id from "user" where created_at >= ${from})
    select count(*) as joined,
      count(*) filter (where exists (select 1 from user_profiles p where p.user_id = who.id and trim(p.resume_text) <> '')) as resume,
      count(*) filter (where exists (select 1 from crawl_jobs c where c.user_id = who.id)) as searched,
      count(*) filter (where exists (select 1 from emails e where e.user_id = who.id)) as wrote,
      count(*) filter (where exists (select 1 from emails e where e.user_id = who.id and e.status = 'sent')) as sent,
      count(*) filter (where exists (select 1 from payments p where p.user_id = who.id and p.status = 'paid')) as paid
    from who`);
  const t = res.rows[0];
  return [
    { label: "Signed up", people: num(t.joined) },
    { label: "Added a resume", people: num(t.resume) },
    { label: "Searched a company", people: num(t.searched) },
    { label: "Wrote an email", people: num(t.wrote) },
    { label: "Sent an email", people: num(t.sent) },
    { label: "Paid", people: num(t.paid) },
  ];
}

async function features(from: SQL): Promise<Ranked[]> {
  const res = await db.execute(sql`
    select label, count(distinct user_id) as people, sum(n) as times from (
      select user_id, amount as n, case when meter = 'site' then 'Company search' when meter = 'resume_scan' then 'Resume scan' else 'AI email draft' end as label
        from usage_events where meter in ('site', 'draft', 'ai', 'resume_scan') and amount > 0 and created_at >= ${from}
      union all select user_id, 1, 'Email sent' from emails where status = 'sent' and sent_at >= ${from}
      union all select user_id, 1, case kind when 'call' then 'Call log' when 'note' then 'Notes' else 'Board moves' end from activities where kind in ('call', 'note', 'status_change') and created_at >= ${from}
      union all select user_id, 1, 'Spreadsheet import' from background_runs where kind = 'import' and created_at >= ${from}
    ) f group by label order by people desc, times desc`);
  return res.rows.map((r) => ({ label: String(r.label), people: num(r.people), times: num(r.times) }));
}

async function topCompanies(from: SQL): Promise<Ranked[]> {
  const res = await db.execute(sql`
    select c.name as label, count(distinct j.user_id) as people, count(*) as times
    from crawl_jobs j join companies c on c.id = j.company_id
    where j.created_at >= ${from} group by c.id, c.name order by people desc, times desc, c.name limit 6`);
  return res.rows.map((r) => ({ label: String(r.label), people: num(r.people), times: num(r.times) }));
}

async function topRoles(from: SQL): Promise<Ranked[]> {
  const res = await db.execute(sql`
    select mode() within group (order by role) as label, count(distinct user_id) as people from (
      select p.user_id, trim(unnest(string_to_array(replace(p.target_roles, E'\n', ','), ','))) as role
      from user_profiles p where p.user_id in (select user_id from (${actions(from, sql`now()`)}) a)
    ) r where role <> '' group by lower(role) order by people desc, 1 limit 6`);
  return res.rows.map((r) => ({ label: String(r.label), people: num(r.people) }));
}

async function plans(): Promise<Ranked[]> {
  const res = await db.execute(sql`
    select case when e.plan in ('student', 'pro', 'power') and e.period_end > now() then initcap(e.plan::text) when e.plan = 'lifetime' then 'Power' else 'Free' end as label, count(*) as people
    from "user" u left join entitlements e on e.user_id = u.id group by 1`);
  const by = new Map(res.rows.map((r) => [String(r.label), num(r.people)]));
  return ["Free", "Student", "Pro", "Power"].map((label) => ({ label, people: by.get(label) ?? 0 }));
}

export async function insights(days: InsightDays) {
  const from = istDay(days - 1);
  const [points, now, before, funnel, used, companies, roles, planRows] = await Promise.all([
    series(days),
    totals(from, sql`now()`),
    totals(istDay(days * 2 - 1), from),
    steps(from),
    features(from),
    topCompanies(from),
    topRoles(from),
    plans(),
  ]);
  return { days, points, now, before, funnel, features: used, companies, roles, plans: planRows };
}
export type Insights = Awaited<ReturnType<typeof insights>>;
