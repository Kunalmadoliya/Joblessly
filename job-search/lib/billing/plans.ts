export type PlanId = "free" | "student" | "pro" | "power";
export type PaidPlanId = Exclude<PlanId, "free">;
/**
 * site: one company search. draft: one AI email draft. resume_scan: one resume read.
 * email: a cap on sends per day (IST); sending isn't paid for.
 */
export type Meter = "email" | "site" | "draft" | "resume_scan";
/** Meters as stored in usage rows. "ai" is the old shared pool; old rows still hold it. */
export type LedgerMeter = Meter | "ai";

export const PAID_PLANS: readonly PaidPlanId[] = ["student", "pro", "power"];

/** Yes-or-no plan features, checked in the service layer (see requireFeature). */
export type PlanFeature = "replyTracking" | "autoFollowUp" | "scheduledSend" | "csvExport" | "priority" | "directoryAccess";

export type PlanSpec = {
  id: PlanId;
  name: string;
  pricePaise: number;
  priceLabel: string;
  /** site, draft and resume_scan are credits for the whole period; email is a cap per day (IST). */
  limits: Record<Meter, number>;
  /** once: Free credits are given one time and never refill. pass: a 30-day pass. */
  window: "once" | "pass";
  /** Most sends in any one hour. */
  hourlySendCap: number;
  /** Most companies on the user's list. null: no limit. */
  savedCompanies: number | null;
  /** Most rows read from one imported sheet. */
  bulkImport: number;
  /** Job Alert Autopilot: jobs processed per month. 0: not in this plan. */
  autopilotJobs: number;
  /** Companies added from the shared directory per month. */
  directoryAddsPerMonth: number;
  features: Record<PlanFeature, boolean>;
  blurb: string;
};

/** `hint` says what uses one, in the user's words. */
export const METER_LABEL: Record<Meter, { one: string; many: string; title: string; hint: string }> = {
  email: { one: "email", many: "emails", title: "Emails today", hint: "Sent from your Gmail. Free, with a daily limit that keeps your account safe." },
  site: { one: "company search", many: "company searches", title: "Company searches", hint: "One for each company we look up for phone numbers and HR emails." },
  draft: { one: "AI email draft", many: "AI email drafts", title: "AI email drafts", hint: "One for each email AI writes. Up to 3 rewrites of the same draft are free." },
  resume_scan: { one: "resume scan", many: "resume scans", title: "Resume scans", hint: "One each time AI reads your resume to fill in your profile." },
};

/** Free regenerations of one draft; the next one uses a draft credit. */
export const FREE_REGENERATIONS = 3;

// Each company search crawls up to 10 pages. Email costs us nothing, so it isn't a
// credit: the daily cap only keeps the user's Gmail account safe.
export const PLANS: Record<PlanId, PlanSpec> = {
  free: {
    id: "free",
    name: "Free",
    pricePaise: 0,
    priceLabel: "₹0",
    limits: { site: 10, draft: 3, resume_scan: 2, email: 10 },
    window: "once",
    hourlySendCap: 15,
    savedCompanies: 50,
    bulkImport: 10,
    autopilotJobs: 0,
    directoryAddsPerMonth: 0,
    features: { replyTracking: false, autoFollowUp: false, scheduledSend: false, csvExport: false, priority: false, directoryAccess: false },
    blurb: "10 company searches and 3 AI email drafts, one time",
  },
  student: {
    id: "student",
    name: "Student",
    pricePaise: 19_900,
    priceLabel: "₹199",
    limits: { site: 30, draft: 15, resume_scan: 5, email: 30 },
    window: "pass",
    hourlySendCap: 15,
    savedCompanies: 200,
    bulkImport: 25,
    autopilotJobs: 0,
    directoryAddsPerMonth: 0,
    features: { replyTracking: true, autoFollowUp: false, scheduledSend: false, csvExport: false, priority: false, directoryAccess: false },
    blurb: "30 company searches and 15 AI email drafts for 30 days",
  },
  pro: {
    id: "pro",
    name: "Pro",
    pricePaise: 49_900,
    priceLabel: "₹499",
    limits: { site: 80, draft: 40, resume_scan: 10, email: 60 },
    window: "pass",
    hourlySendCap: 15,
    savedCompanies: 500,
    bulkImport: 50,
    autopilotJobs: 25,
    directoryAddsPerMonth: 100,
    features: { replyTracking: true, autoFollowUp: true, scheduledSend: true, csvExport: false, priority: false, directoryAccess: true },
    blurb: "80 company searches and 40 AI email drafts for 30 days",
  },
  power: {
    id: "power",
    name: "Power",
    pricePaise: 99_900,
    priceLabel: "₹999",
    limits: { site: 150, draft: 80, resume_scan: 20, email: 100 },
    window: "pass",
    hourlySendCap: 15,
    savedCompanies: null,
    bulkImport: 100,
    autopilotJobs: 60,
    directoryAddsPerMonth: 300,
    features: { replyTracking: true, autoFollowUp: true, scheduledSend: true, csvExport: true, priority: true, directoryAccess: true },
    blurb: "150 company searches and 80 AI email drafts for 30 days",
  },
};

/**
 * Features that are built and switched on. A plan line for a feature appears on the
 * pricing pages only once it's here, so the pages never promise what isn't live.
 */
// The Gmail features (reply tracking, follow-ups, Autopilot) stay off here until GMAIL_SYNC_ENABLED
// is on in production; add them then.
export const LIVE_FEATURES: ReadonlySet<PlanFeature | "autopilot"> = new Set<PlanFeature | "autopilot">(["directoryAccess"]);

/** What a plan gives, in the words the pricing pages use: one concrete thing per line. */
export function planPoints(p: PlanSpec): string[] {
  const live = (f: PlanFeature | "autopilot") => LIVE_FEATURES.has(f);
  const points = [
    `${p.limits.site} company searches: phone numbers and HR emails`,
    `${p.limits.draft} AI email drafts`,
    `${p.limits.resume_scan} resume scans`,
    `Send up to ${p.limits.email} emails a day from your Gmail`,
    p.savedCompanies === null ? "Unlimited saved companies" : `Save up to ${p.savedCompanies} companies`,
  ];
  if (live("replyTracking") && p.features.replyTracking) points.push("Reply tracking in your Gmail");
  if (live("autoFollowUp") && p.features.autoFollowUp) points.push("Auto follow-up, once per company");
  if (live("autopilot") && p.autopilotJobs > 0) points.push(`Job Alert Autopilot: ${p.autopilotJobs} jobs a month`);
  if (live("directoryAccess") && p.features.directoryAccess) points.push(`Company directory: add ${p.directoryAddsPerMonth} companies a month, no search credit`);
  if (live("scheduledSend") && p.features.scheduledSend) points.push("Scheduled sending at the best time (IST)");
  if (live("csvExport") && p.features.csvExport) points.push("CSV export");
  if (live("priority") && p.features.priority) points.push("Priority processing");
  return points;
}

/** The "What counts as what" table: what each unit is, and whether it uses a credit. */
export function creditUnits(): { unit: string; what: string; cost: string }[] {
  const rows = [
    {
      unit: "Company search",
      what: "One company website scan (up to 10 pages: contact, about, careers, team). Finds HR emails and phone numbers. If the site has none, it also searches the web for them.",
      cost: "1 search",
    },
    {
      unit: "AI email draft",
      what: `One personalised email written from your profile and that company's info. Editing is free, and so are up to ${FREE_REGENERATIONS} rewrites of the same draft.`,
      cost: "1 draft",
    },
    { unit: "Resume scan", what: "Reads your resume and builds your profile.", cost: "1 scan" },
    { unit: "Sending an email", what: "Sent from your own Gmail. Free, but limited per day to protect your Gmail account.", cost: "No" },
    { unit: "Call tracker and reminders", what: "Log calls, set reminders, update status.", cost: "No" },
  ];
  if (LIVE_FEATURES.has("autoFollowUp")) rows.push({ unit: "Auto follow-up", what: "One short follow-up per company, 3 days after the first email if there is no reply.", cost: "No" });
  if (LIVE_FEATURES.has("replyTracking")) rows.push({ unit: "Reply tracking", what: "Detects replies and bounces in your Gmail and updates the company status.", cost: "No" });
  if (LIVE_FEATURES.has("autopilot")) {
    rows.push({
      unit: "Job Alert Autopilot",
      what: "Reads job-alert emails from portals in your Gmail, finds the company's HR contact and drafts an email for you to approve. Each job uses 1 search and 1 draft.",
      cost: "Uses the credits above",
    });
  }
  return rows;
}

/** Free in every plan: none of these use a credit. */
export const PLAN_INCLUDES = [
  "Company brief",
  "Call log and call-back reminders",
  "Job board",
  "Follow-up reminders",
  "Gmail inbox sorting",
];

export const PASS_DAYS = 30;
export const isPaidPlan = (p: string): p is PaidPlanId => (PAID_PLANS as readonly string[]).includes(p);

/**
 * The database still holds "lifetime" for users who bought it before these plans.
 * They keep Power for good, with credits refilling each month.
 */
export const planFromDb = (p: PlanId | "lifetime"): PlanId => (p === "lifetime" ? "power" : p);
