import { count, desc, eq, gte, ilike, or, sql, sum } from "drizzle-orm";
import type { PlanId } from "@/lib/billing/plans";
import { db } from "@/lib/db";
import type { Extras } from "@/server/modules/billing/periods";
import { adminActions, callbacks, crawlJobs, emails, entitlements, payments, session, user } from "@/lib/db/schema";

// Database access for the admin area. Reads across all users; only admin routes call it.

const startOfIstDay = () => {
  const ist = new Date(Date.now() + 5.5 * 3600_000);
  ist.setUTCHours(0, 0, 0, 0);
  return new Date(ist.getTime() - 5.5 * 3600_000);
};

export async function overview() {
  const today = startOfIstDay();
  const [[users], [usersToday], plans, [revenue], [sentToday], [sentAll], [searchesToday], [failedToday], queues] = await Promise.all([
    db.select({ n: count() }).from(user),
    db.select({ n: count() }).from(user).where(gte(user.createdAt, today)),
    db.select({ plan: entitlements.plan, n: count() }).from(entitlements).groupBy(entitlements.plan),
    db.select({ paise: sum(payments.amountPaise) }).from(payments).where(eq(payments.status, "paid")),
    db.select({ n: count() }).from(emails).where(sql`${emails.status} = 'sent' and ${emails.sentAt} >= ${today}`),
    db.select({ n: count() }).from(emails).where(eq(emails.status, "sent")),
    db.select({ n: count() }).from(crawlJobs).where(gte(crawlJobs.createdAt, today)),
    db.select({ n: count() }).from(crawlJobs).where(sql`${crawlJobs.status} = 'failed' and ${crawlJobs.createdAt} >= ${today}`),
    jobCounts(today),
  ]);
  const paid = Object.fromEntries(plans.map((p) => [p.plan, p.n]));
  return {
    users: users.n,
    usersToday: usersToday.n,
    student: paid.student ?? 0,
    pro: paid.pro ?? 0,
    // Old Lifetime buyers have Power for good.
    power: (paid.power ?? 0) + (paid.lifetime ?? 0),
    revenueRupees: Math.round(Number(revenue.paise ?? 0) / 100),
    sentToday: sentToday.n,
    sentAll: sentAll.n,
    searchesToday: searchesToday.n,
    failedToday: failedToday.n,
    queues,
  };
}

/** Escape LIKE wildcards so a search for "a_b" or "50%" matches those characters literally. */
const likeText = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export async function listUsers(q: string) {
  const where = q ? or(ilike(user.email, likeText(q)), ilike(user.name, likeText(q))) : undefined;
  return db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      createdAt: user.createdAt,
      plan: entitlements.plan,
      periodEnd: entitlements.periodEnd,
      banned: user.banned,
      searches30: sql<number>`(select coalesce(sum(amount),0)::int from usage_events e where e.user_id = ${user.id} and e.meter = 'site' and e.created_at > now() - interval '30 days')`,
      ai30: sql<number>`(select coalesce(sum(amount),0)::int from usage_events e where e.user_id = ${user.id} and e.meter in ('ai', 'draft', 'resume_scan') and e.created_at > now() - interval '30 days')`,
      lastActive: sql<string | null>`(select max(s.updated_at) from session s where s.user_id = ${user.id})`,
      sent: sql<number>`(select count(*)::int from emails e where e.user_id = ${user.id} and e.status = 'sent')`,
      companies: sql<number>`(select count(*)::int from pipeline_entries p where p.user_id = ${user.id})`,
    })
    .from(user)
    .leftJoin(entitlements, eq(entitlements.userId, user.id))
    .where(where)
    .orderBy(desc(user.createdAt))
    .limit(100);
}

export async function recentPayments() {
  return db
    .select({
      id: payments.id,
      email: user.email,
      plan: payments.plan,
      amountPaise: payments.amountPaise,
      status: payments.status,
      createdAt: payments.createdAt,
      orderId: payments.razorpayOrderId,
    })
    .from(payments)
    .innerJoin(user, eq(user.id, payments.userId))
    .orderBy(desc(payments.createdAt))
    .limit(30);
}

export async function setPlanRow(userId: string, plan: PlanId, days: number) {
  const periodEnd = plan !== "free" ? new Date(Date.now() + days * 86_400_000) : null;
  await db
    .insert(entitlements)
    .values({ userId, plan, periodEnd })
    .onConflictDoUpdate({ target: entitlements.userId, set: { plan, periodEnd } });
}

export type DayPoint = { day: string; signups: number; searches: number; emails: number; ai: number };

export async function dailySeries(userId?: string): Promise<DayPoint[]> {
  const only = userId ? sql`and e.user_id = ${userId}` : sql``;
  const res = await db.execute(sql`
    with days as (
      select generate_series((now() at time zone 'Asia/Kolkata')::date - 29, (now() at time zone 'Asia/Kolkata')::date, interval '1 day')::date as d
    )
    select to_char(d, 'YYYY-MM-DD') as day,
      (select count(*) from "user" u where (u.created_at at time zone 'Asia/Kolkata')::date = d ${userId ? sql`and u.id = ${userId}` : sql``})::int as signups,
      (select coalesce(sum(amount), 0) from usage_events e where e.meter = 'site' and (e.created_at at time zone 'Asia/Kolkata')::date = d ${only})::int as searches,
      (select coalesce(sum(amount), 0) from usage_events e where e.meter = 'email' and (e.created_at at time zone 'Asia/Kolkata')::date = d ${only})::int as emails,
      (select coalesce(sum(amount), 0) from usage_events e where e.meter in ('ai', 'draft', 'resume_scan') and (e.created_at at time zone 'Asia/Kolkata')::date = d ${only})::int as ai
    from days order by d`);
  return (res.rows as DayPoint[]).map((r) => ({ day: r.day, signups: Number(r.signups), searches: Math.max(0, Number(r.searches)), emails: Math.max(0, Number(r.emails)), ai: Math.max(0, Number(r.ai)) }));
}

export async function setExtrasRow(userId: string, extras: Extras) {
  const set = { extraSite: extras.site, extraEmail: extras.email, extraDraft: extras.draft, extraScan: extras.resume_scan };
  await db.insert(entitlements).values({ userId, plan: "free", ...set }).onConflictDoUpdate({ target: entitlements.userId, set });
}

export async function setBlockedRow(userId: string, blocked: boolean, reason: string | null) {
  await db.update(user).set({ banned: blocked, banReason: blocked ? reason : null }).where(eq(user.id, userId));
  if (blocked) await db.delete(session).where(eq(session.userId, userId));
}

export async function findUserBasics(id: string) {
  return (
    (await db.query.user.findFirst({ where: eq(user.id, id), columns: { id: true, name: true, email: true, createdAt: true, banned: true, banReason: true } })) ??
    null
  );
}

export async function findEntitlement(userId: string) {
  return (await db.query.entitlements.findFirst({ where: eq(entitlements.userId, userId) })) ?? null;
}

export async function userTotals(id: string) {
  const res = await db.execute(sql`select
      (select count(*) from pipeline_entries where user_id = ${id})::int as companies,
      (select count(*) from emails where user_id = ${id} and status = 'sent')::int as sent,
      (select coalesce(sum(amount),0) from usage_events where user_id = ${id} and meter = 'site')::int as searches,
      (select coalesce(sum(amount),0) from usage_events where user_id = ${id} and meter in ('ai', 'draft', 'resume_scan'))::int as ai,
      (select count(*) from user_memories where user_id = ${id})::int as memories,
      (select max(updated_at) from session where user_id = ${id}) as last_active`);
  const t = res.rows[0] as Record<string, unknown>;
  return {
    companies: Number(t.companies),
    sent: Number(t.sent),
    searches: Number(t.searches),
    ai: Number(t.ai),
    memories: Number(t.memories),
    lastActive: (t.last_active as string | null) ?? null,
  };
}

export async function insertAdminAction(row: typeof adminActions.$inferInsert) {
  await db.insert(adminActions).values(row);
}

export async function listAdminActions(targetUserId: string, limit = 20) {
  return db
    .select({ action: adminActions.action, detail: adminActions.detail, adminEmail: adminActions.adminEmail, createdAt: adminActions.createdAt })
    .from(adminActions)
    .where(eq(adminActions.targetUserId, targetUserId))
    .orderBy(desc(adminActions.createdAt))
    .limit(limit);
}

export type Overview = Awaited<ReturnType<typeof overview>>;
export type AdminUser = Awaited<ReturnType<typeof listUsers>>[number];
export type AdminPayment = Awaited<ReturnType<typeof recentPayments>>[number];

// Background work now runs on Inngest (see its dashboard for runs and retries).
// These counts come from the database, so the admin table keeps its columns.
async function jobCounts(today: Date) {
  const [[crawl], [send], [cb]] = await Promise.all([
    db
      .select({
        waiting: sql<number>`count(*) filter (where ${crawlJobs.status} = 'queued')::int`,
        active: sql<number>`count(*) filter (where ${crawlJobs.status} in ('resolving', 'crawling', 'enriching'))::int`,
        failed: sql<number>`count(*) filter (where ${crawlJobs.status} = 'failed' and ${crawlJobs.createdAt} >= ${today})::int`,
      })
      .from(crawlJobs),
    db
      .select({
        active: sql<number>`count(*) filter (where ${emails.status} = 'sending')::int`,
        failed: sql<number>`count(*) filter (where ${emails.status} = 'failed' and ${emails.updatedAt} >= ${today})::int`,
      })
      .from(emails),
    db
      .select({
        waiting: sql<number>`count(*) filter (where ${callbacks.dueAt} <= now() and ${callbacks.notifiedAt} is null)::int`,
        delayed: sql<number>`count(*) filter (where ${callbacks.dueAt} > now())::int`,
      })
      .from(callbacks)
      .where(eq(callbacks.status, "pending")),
  ]);
  return [
    { name: "Crawl", waiting: crawl.waiting, active: crawl.active, delayed: 0, failed: crawl.failed },
    { name: "Send", waiting: 0, active: send.active, delayed: 0, failed: send.failed },
    { name: "Call-backs", waiting: cb.waiting, active: 0, delayed: cb.delayed, failed: 0 },
  ];
}
