import "server-only";
import { createHash } from "node:crypto";
import { HttpError } from "@/lib/api";
import { rateLimit } from "@/server/cache/rate-limit";
import { cacheGet, cacheSet } from "@/server/cache/redis-safe";
import { aiEnabled, embed, embedMany } from "@/server/integrations/openai";
import { assertRoomForCompany, directoryAddLimit, hasFeature, requireFeature, usage } from "@/server/modules/billing/billing.service";
import { resolveMx } from "node:dns/promises";
import { ensureEntry, logActivity } from "@/server/modules/pipeline/pipeline.service";
import { findProfile } from "@/server/modules/profile/profile.repository";
import {
  companiesWithoutEmbedding,
  contactsOf,
  contactsToReverify,
  countAddsSince,
  findAccountEmail,
  findContact,
  findDirectoryCompany,
  insertAdd,
  insertTakedown,
  insertTeaserEvent,
  isInUserList,
  markContactStale,
  matchingCompanies,
  recomputeSignals,
  removeContactsForDomain,
  reportContact,
  setCompanyEmbedding,
  setContactVerified,
  setTakedownStatus,
  trendingCompanies,
  type DirectoryCompany,
} from "./directory.repository";
import { DIRECTORY, isShareableContact, maskContact, roleLabelFor, teaserCopy } from "./directory-rules";

// Company Directory for Pro and Power, and the upgrade teaser for Free and Student.
// Only public company-level contacts are ever shown (see isShareableContact). The teaser
// masks every value here, on the server: the real value never reaches the browser.

const MONTH = 30 * 86_400_000;

/** What the profile says the user wants: an embedding (cached a day) and keywords. */
async function fitFor(userId: string) {
  const p = await findProfile(userId);
  const keywords = [p?.targetRoles ?? "", p?.skills ?? "", p?.headline ?? ""].join(",").split(/[,\n;/]+/).map((s) => s.trim()).filter(Boolean);
  const text = [p?.headline, p?.targetRoles, p?.currentRole, p?.skills].filter(Boolean).join("\n");
  if (!text || !aiEnabled()) return { vector: null, keywords };
  const key = `dir-fit:${userId}:${createHash("sha1").update(text).digest("hex").slice(0, 16)}`;
  const cached = await cacheGet(key);
  if (cached) return { vector: JSON.parse(cached) as number[], keywords };
  const vector = await embed(text).catch(() => null);
  if (vector) await cacheSet(key, JSON.stringify(vector), 86_400);
  return { vector, keywords };
}

type SharedContact = { id: string; companyId: string; kind: "email" | "phone"; value: string; roleLabel: string };

/** The contacts of these companies that may be shown to other users. */
async function shareableContacts(companyIds: string[]): Promise<SharedContact[]> {
  const rows = await contactsOf(companyIds);
  return rows
    .filter((c) => isShareableContact(c, c.domain))
    .map((c) => ({ id: c.id, companyId: c.companyId, kind: c.kind, value: c.value, roleLabel: c.roleLabel ?? roleLabelFor(c.kind, c.value, c.label) }));
}

/** A company card: public details and how many shareable contacts it has. Counts of users only at 3 or more. */
async function cards(list: DirectoryCompany[]) {
  const shared = await shareableContacts(list.map((c) => c.id));
  return list
    .map((c) => {
      const mine = shared.filter((s) => s.companyId === c.id);
      return {
        id: c.id,
        name: c.name,
        domain: c.domain,
        industry: c.industry,
        summary: c.summary?.slice(0, 280) ?? null,
        hiringRoles: c.hiringRoles.slice(0, 5),
        emails: mine.filter((s) => s.kind === "email").length,
        phones: mine.filter((s) => s.kind === "phone").length,
        addedBy: c.distinctUsers30d >= DIRECTORY.minUsers ? c.distinctUsers30d : null,
      };
    })
    .filter((c) => c.emails + c.phones > 0);
}

export async function trending(userId: string) {
  await requireFeature(userId, "directoryAccess", "The company directory");
  return { items: await cards(await trendingCompanies(userId)) };
}

export async function recommended(userId: string) {
  await requireFeature(userId, "directoryAccess", "The company directory");
  return { items: await cards(await matchingCompanies(userId, await fitFor(userId))) };
}

/** Good fits that few people emailed lately, so not everyone goes to the same companies. */
export async function underContacted(userId: string) {
  await requireFeature(userId, "directoryAccess", "The company directory");
  return { items: await cards(await matchingCompanies(userId, await fitFor(userId), { maxOutreach: DIRECTORY.underContacted })) };
}

/** Copy a directory company into the user's list. No search credit; capped per month. */
export async function addFromDirectory(userId: string, companyId: string) {
  await requireFeature(userId, "directoryAccess", "The company directory");
  await rateLimit(`dir-add:${userId}`, 30, 60, "adds a minute");
  const company = await findDirectoryCompany(companyId);
  if (!company || company.takenDown) throw new HttpError(404, "That company isn't in the directory.");
  if (await isInUserList(userId, companyId)) throw new HttpError(409, "This company is already in your list.", "already_added");
  const shared = await shareableContacts([companyId]);
  if (!shared.length) throw new HttpError(404, "That company has no contacts to share right now.");
  const limit = await directoryAddLimit(userId);
  if (limit !== null && (await countAddsSince(userId, new Date(Date.now() - MONTH))) >= limit) {
    throw new HttpError(402, `You've added ${limit} companies from the directory in the last 30 days, the most your plan allows.`, "directory_adds_full");
  }
  await assertRoomForCompany(userId, companyId);
  const best = shared.find((s) => s.kind === "email") ?? shared[0];
  const entryId = await ensureEntry(userId, companyId, best.id);
  await insertAdd(userId, companyId);
  await logActivity(userId, entryId, "note", "Added from the company directory.");
  return { entryId, companyId };
}

/** "Wrong contact": two reports from different users mark it stale until the next crawl. */
export async function reportWrongContact(userId: string, contactId: string, reason: string) {
  await rateLimit(`dir-report:${userId}`, 20, 3600, "reports an hour");
  const contact = await findContact(contactId);
  if (!contact || !(await isInUserList(userId, contact.companyId))) throw new HttpError(404, "That contact isn't in your list.");
  const reports = await reportContact(userId, contactId, reason);
  if (reports >= DIRECTORY.staleAfter) await markContactStale(contactId);
  return { reported: true };
}

const normDomain = (d: string) => d.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0];

/**
 * A company asks to be removed. Someone signed in with a verified address at that domain is
 * honoured at once; anyone else's request waits for an admin.
 */
export async function requestTakedown(userId: string, domainInput: string, reason: string) {
  await rateLimit(`dir-takedown:${userId}`, 5, 3600, "takedown requests an hour");
  const account = await findAccountEmail(userId);
  const domain = normDomain(domainInput);
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)) throw new HttpError(400, "Enter the company's website, like acme.in.");
  const emailDomain = account?.email.toLowerCase().split("@")[1] ?? "";
  const owner = Boolean(account?.emailVerified) && (emailDomain === domain || emailDomain.endsWith(`.${domain}`));
  const row = await insertTakedown(domain, userId, reason, owner ? "honored" : "pending");
  if (owner) await removeContactsForDomain(domain);
  return { id: row.id, status: row.status };
}

/** Admin: honour or reject a pending takedown. */
export async function decideTakedown(id: string, status: "honored" | "rejected") {
  const row = await setTakedownStatus(id, status);
  if (!row) throw new HttpError(404, "That takedown doesn't exist.");
  if (status === "honored") await removeContactsForDomain(row.domain);
  return row;
}

// ---- Upgrade teaser (Free and Student) ----

/**
 * Real directory matches for the profile, masked. Shown only with 5 or more real matches,
 * at most 3 cards. Every value is masked here; the real one is never in the response.
 */
export async function teaser(userId: string) {
  if (await hasFeature(userId, "directoryAccess")) return { show: false as const };
  const matches = await matchingCompanies(userId, await fitFor(userId), { limit: 40 });
  const shared = await shareableContacts(matches.map((m) => m.id));
  const withContacts = matches.filter((m) => shared.some((s) => s.companyId === m.id));
  if (withContacts.length < DIRECTORY.teaserMinMatches) return { show: false as const };

  const u = await usage(userId);
  const site = u.meters.site;
  const cardsOut = withContacts.slice(0, DIRECTORY.teaserMaxCards).map((m) => {
    const c = shared.find((s) => s.companyId === m.id && s.kind === "email") ?? shared.find((s) => s.companyId === m.id)!;
    return { companyName: m.name, roleLabel: c.roleLabel, kind: c.kind, masked: maskContact(c.kind, c.value) };
  });
  const contactsCount = shared.filter((s) => withContacts.some((m) => m.id === s.companyId)).length;
  return {
    show: true as const,
    contacts: contactsCount,
    companies: withContacts.length,
    cards: cardsOut,
    lines: teaserCopy({ contacts: contactsCount, companies: withContacts.length, plan: u.plan, siteLeft: site.unlimited ? null : Math.max(0, site.limit - site.used) }),
  };
}

export async function trackTeaser(userId: string, event: "teaser_viewed" | "teaser_dismissed" | "upgrade_clicked") {
  await rateLimit(`teaser:${userId}`, 60, 3600, "teaser events an hour");
  await insertTeaserEvent(userId, event);
  return { ok: true };
}

// ---- Jobs ----

/** False only when DNS says the domain has no mail server. A lookup that fails for any other reason counts as fine. */
async function stillTakesMail(domain: string) {
  try {
    return (await resolveMx(domain)).length > 0;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    return !(code === "ENODATA" || code === "ENOTFOUND");
  }
}

/** Nightly: recount signals and embed new company summaries for matching. */
export async function refreshDirectory() {
  await recomputeSignals();
  if (!aiEnabled()) return { embedded: 0 };
  const rows = await companiesWithoutEmbedding(100);
  const vectors = await embedMany(rows.map((r) => [r.name, r.industry, r.summary, r.hiringRoles.join(", ")].filter(Boolean).join("\n")));
  let embedded = 0;
  for (let i = 0; i < rows.length; i++) {
    const v = vectors[i];
    if (v) {
      await setCompanyEmbedding(rows[i].id, v);
      embedded++;
    }
  }
  return { embedded };
}

/** Weekly: contacts not checked in 60 days. A domain that no longer takes mail marks them stale. */
export async function reverifyContacts() {
  const rows = await contactsToReverify();
  const byDomain = new Map<string, boolean>();
  let stale = 0;
  for (const r of rows) {
    const domain = r.value.toLowerCase().split("@")[1] ?? "";
    if (!byDomain.has(domain)) byDomain.set(domain, await stillTakesMail(domain));
    const ok = byDomain.get(domain)!;
    await setContactVerified(r.id, ok);
    if (!ok) stale++;
  }
  return { checked: rows.length, stale };
}
