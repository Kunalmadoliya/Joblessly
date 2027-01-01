import "server-only";
import { and, count, desc, eq, gte, inArray, sql, type SQL } from "drizzle-orm";
import { HttpError } from "@/lib/api";
import { db } from "@/lib/db";
import { inboxMessages, senderMemory } from "@/lib/db/schema";
import { INBOX_ACCESS } from "@/lib/gmail-scopes";
import { isKnownSite, isSharedMail, KNOWN_SITE_DOMAINS, readSite, sameSite, siteName, siteRoot } from "@/lib/job-sites";
import { autopilotJobLimit } from "@/server/modules/billing/billing.service";
import { listRecentInbox } from "@/server/modules/gmail/gmail.service";
import { isAtsSender } from "@/server/modules/inbox/mail-signals";

const MOST_SITES = 30;
const LOOK_BACK_DAYS = 30;
/** Words in a subject that point at a job alert. Narrower than the ones used for replies. */
const ALERT_SUBJECT = "\\m(jobs?|hiring|internships?|openings?|vacanc(y|ies)|walk-?ins?|freshers?)\\M";

const fromSite = (domain: string): SQL => sql`(${inboxMessages.fromDomain} = ${domain} or ${inboxMessages.fromDomain} like ${`%.${domain}`})`;
const unsorted = (userId: string) => and(eq(inboxMessages.userId, userId), inArray(inboxMessages.category, ["noise", "unknown"]));

const addedSites = async (userId: string) =>
  (await db.select({ domain: senderMemory.domain }).from(senderMemory).where(and(eq(senderMemory.userId, userId), eq(senderMemory.category, "job_alert"))).orderBy(senderMemory.domain)).map((r) => r.domain);

/** The sites this person added, and senders in their inbox that look like job sites we don't know. */
export async function listJobSites(userId: string) {
  const [added, senders] = await Promise.all([
    addedSites(userId),
    db
      .select({ domain: inboxMessages.fromDomain, n: count() })
      .from(inboxMessages)
      .where(and(unsorted(userId), gte(inboxMessages.receivedAt, new Date(Date.now() - LOOK_BACK_DAYS * 86_400_000)), sql`${inboxMessages.subject} ~* ${ALERT_SUBJECT}`))
      .groupBy(inboxMessages.fromDomain)
      .orderBy(desc(count()))
      .limit(50),
  ]);
  const found = new Map<string, number>();
  for (const s of senders) {
    if (!s.domain || isKnownSite(s.domain) || isSharedMail(s.domain) || isAtsSender(s.domain) || added.some((a) => sameSite(s.domain, a))) continue;
    const root = siteRoot(s.domain);
    found.set(root, (found.get(root) ?? 0) + s.n);
  }
  return {
    added: added.filter((d) => !isKnownSite(d)).map((domain) => ({ domain, name: siteName(domain) })),
    found: [...found].slice(0, 5).map(([domain, emails]) => ({ domain, name: siteName(domain), emails })),
  };
}

/** Moves mail that was set aside into the job alerts, for these sites only. Replies from companies stay where they are. */
async function refile(userId: string, domains: readonly string[]) {
  const moved = await db
    .update(inboxMessages)
    .set({ category: "job_alert", outcome: null, needsReview: false, decidedBy: "rules" })
    .where(and(unsorted(userId), sql`(${sql.join(domains.map(fromSite), sql` or `)})`))
    .returning({ id: inboxMessages.id });
  return moved.length;
}

/** Mail sorted before we knew a site is still marked as noise. Runs with every check. */
export const refileKnownSites = (userId: string) => refile(userId, KNOWN_SITE_DOMAINS);

/** Older alerts from one site, which the two-day inbox check wouldn't reach. */
async function fetchOlder(userId: string, domain: string) {
  const { items } = await listRecentInbox(userId, LOOK_BACK_DAYS, 20, domain);
  const rows = items
    .filter((m) => sameSite(m.fromDomain.toLowerCase(), domain) && !m.labelIds.includes("SPAM") && !m.labelIds.includes("TRASH"))
    .map((m) => ({
      userId,
      gmailMessageId: m.id,
      gmailThreadId: m.threadId,
      fromAddress: m.fromAddress || m.from,
      fromDomain: m.fromDomain,
      subject: m.subject,
      snippet: m.snippet,
      receivedAt: m.receivedAt,
      category: "job_alert" as const,
      confidence: 0.95,
      decidedBy: "memory" as const,
      archived: !m.labelIds.includes("INBOX"),
    }));
  if (!rows.length) return 0;
  return (await db.insert(inboxMessages).values(rows).onConflictDoNothing().returning({ id: inboxMessages.id })).length;
}

export async function addJobSite(userId: string, input: string) {
  if (!INBOX_ACCESS) throw new HttpError(503, "Job Alert Autopilot isn't switched on for this app yet.", "autopilot_off");
  if ((await autopilotJobLimit(userId)) === 0) throw new HttpError(402, "Job Alert Autopilot comes with the Student, Pro and Power plans.", "feature_locked");
  const site = readSite(input);
  if ("problem" in site) throw new HttpError(400, site.problem, "bad_site");
  const { domain } = site;
  if (isAtsSender(domain)) throw new HttpError(400, "Companies use that one to reply to you, so its mail stays in Replies.", "bad_site");
  if (!isKnownSite(domain)) {
    const added = await addedSites(userId);
    if (!added.includes(domain) && added.length >= MOST_SITES) throw new HttpError(409, `You can add up to ${MOST_SITES} sites. Remove one first.`, "too_many_sites");
    await db
      .insert(senderMemory)
      .values({ userId, domain, category: "job_alert", outcome: null })
      .onConflictDoUpdate({ target: [senderMemory.userId, senderMemory.domain], set: { category: "job_alert", outcome: null, updatedAt: new Date() } });
  }
  const moved = await refile(userId, [domain]);
  // The site is saved by now. If Gmail is slow, the next check still picks up new alerts.
  const older = await fetchOlder(userId, domain).catch((err) => {
    console.error("job sites: older alerts not read", err);
    return 0;
  });
  return { domain, name: siteName(domain), alerts: moved + older };
}

export async function removeJobSite(userId: string, domain: string) {
  await db.delete(senderMemory).where(and(eq(senderMemory.userId, userId), eq(senderMemory.domain, domain), eq(senderMemory.category, "job_alert")));
  if (!isKnownSite(domain)) await db.update(inboxMessages).set({ category: "noise" }).where(and(eq(inboxMessages.userId, userId), eq(inboxMessages.category, "job_alert"), fromSite(domain)));
  return { removed: true };
}
