import { relations } from "drizzle-orm";
import type { LedgerMeter } from "@/lib/billing/plans";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  vector,
} from "drizzle-orm/pg-core";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
};

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  banned: boolean("banned").notNull().default(false),
  banReason: text("ban_reason"),
  ...timestamps,
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    ...timestamps,
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    ...timestamps,
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  ...timestamps,
});

export const crawlStatus = pgEnum("crawl_status", ["pending", "crawling", "done", "failed"]);

export const companies = pgTable("companies", {
  id: uuid("id").primaryKey().defaultRandom(),
  domain: text("domain").notNull().unique(),
  name: text("name").notNull(),
  summary: text("summary"),
  industry: text("industry"),
  sizeHint: text("size_hint"),
  hiringRoles: jsonb("hiring_roles").$type<string[]>().default([]).notNull(),
  crawlStatus: crawlStatus("crawl_status").default("pending").notNull(),
  lastCrawledAt: timestamp("last_crawled_at", { withTimezone: true }),
  // Directory: the summary embedded for "Recommended for you" (filled by a nightly job).
  embedding: vector("embedding", { dimensions: 1536 }),
  ...timestamps,
});

export const contactKind = pgEnum("contact_kind", ["phone", "email"]);
export const contactSource = pgEnum("contact_source", ["crawled", "pattern", "import", "manual", "web"]);

export const contacts = pgTable(
  "contacts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    kind: contactKind("kind").notNull(),
    value: text("value").notNull(),
    label: text("label"),
    source: contactSource("source").notNull(),
    sourceUrl: text("source_url"),

    confidence: integer("confidence").notNull().default(50),

    verified: boolean("verified").notNull().default(false),
    // Directory: a short public label (HR, Careers, Office), and whether it may still be shown.
    // stale: two failed sends or two "wrong contact" reports, re-checked on the next crawl.
    // removed: a takedown; never shown or used again.
    roleLabel: text("role_label"),
    status: text("status").$type<"active" | "stale" | "removed">().default("active").notNull(),
    bounceCount: integer("bounce_count").default(0).notNull(),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [uniqueIndex("contacts_company_kind_value_uq").on(t.companyId, t.kind, t.value)],
);

export const jobStatus = pgEnum("job_status", [
  "queued",
  "resolving",
  "crawling",
  "enriching",
  "done",
  "failed",
]);

export const crawlJobs = pgTable(
  "crawl_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    query: text("query").notNull(),
    companyId: uuid("company_id").references(() => companies.id, { onDelete: "set null" }),
    status: jobStatus("status").default("queued").notNull(),
    pagesCrawled: integer("pages_crawled").default(0).notNull(),
    error: text("error"),
    // Set when a background task queues the crawl, so a retried step never queues it twice.
    idempotencyKey: text("idempotency_key").unique(),
    // The credit reserved for this crawl, when queued that way (see idempotencyKey).
    creditKey: text("credit_key"),
    ...timestamps,
  },
  (t) => [index("crawl_jobs_user_idx").on(t.userId, t.createdAt)],
);

export const pipelineStatus = pgEnum("pipeline_status", [
  "to_call",
  "called",
  "awaiting",
  "selected",
  "rejected",
]);

export const pipelineEntries = pgTable(
  "pipeline_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    contactId: uuid("contact_id").references(() => contacts.id, { onDelete: "set null" }),
    status: pipelineStatus("status").default("to_call").notNull(),
    nextFollowUpAt: timestamp("next_follow_up_at", { withTimezone: true }),
    notes: text("notes"),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("pipeline_user_company_uq").on(t.userId, t.companyId),
    index("pipeline_user_status_idx").on(t.userId, t.status),
  ],
);

export const activityKind = pgEnum("activity_kind", [
  "call",
  "email_sent",
  "email_received",
  "status_change",
  "note",
]);

export const activities = pgTable(
  "activities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    entryId: uuid("entry_id")
      .notNull()
      .references(() => pipelineEntries.id, { onDelete: "cascade" }),
    kind: activityKind("kind").notNull(),
    body: text("body").notNull(),
    meta: jsonb("meta").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("activities_entry_idx").on(t.entryId, t.createdAt)],
);

export const emailStatus = pgEnum("email_status", ["draft", "sending", "sent", "failed"]);

export const emails = pgTable(
  "emails",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    toAddress: text("to_address").notNull(),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    status: emailStatus("status").default("draft").notNull(),
    // AI rewrites of this draft so far; the first FREE_REGENERATIONS use no credit.
    regenerations: integer("regenerations").default(0).notNull(),
    // What the AI said it used, and what it left out for lack of input. For debugging drafts.
    usedFacts: jsonb("used_facts").$type<string[]>(),
    skippedBecauseMissing: jsonb("skipped_because_missing").$type<string[]>(),
    // manual: the user approved it. follow_up and autopilot: sent by automation (paced, with an opt-out footer).
    kind: text("kind").$type<"manual" | "follow_up" | "autopilot">().default("manual").notNull(),
    // Set when Gmail reports the email bounced. Two bounces in the last ten sends pause automation.
    bouncedAt: timestamp("bounced_at", { withTimezone: true }),
    gmailMessageId: text("gmail_message_id"),
    gmailThreadId: text("gmail_thread_id"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    error: text("error"),
    ...timestamps,
  },
  (t) => [
    index("emails_user_idx").on(t.userId, t.createdAt),
    index("emails_thread_idx").on(t.userId, t.gmailThreadId),
  ],
);

export const mailCategory = pgEnum("mail_category", [
  "company_reply",
  "job_alert",
  "noise",
  "unknown",
]);
export const mailOutcome = pgEnum("mail_outcome", [
  "selected",
  "interview",
  "assessment",
  "rejected",
  "auto_ack",
  "info_request",
  "other",
]);
export const decidedBy = pgEnum("decided_by", [
  "gmail",
  "thread",
  "domain",
  "memory",
  "rules",
  "ai",
  "user",
]);

export const inboxMessages = pgTable(
  "inbox_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    gmailMessageId: text("gmail_message_id").notNull(),
    gmailThreadId: text("gmail_thread_id").notNull(),
    fromAddress: text("from_address").notNull(),
    fromDomain: text("from_domain").notNull(),
    subject: text("subject").notNull(),
    snippet: text("snippet").notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull(),
    category: mailCategory("category").notNull(),
    outcome: mailOutcome("outcome"),
    confidence: real("confidence").notNull().default(1),
    decidedBy: decidedBy("decided_by").notNull(),
    needsReview: boolean("needs_review").notNull().default(false),
    archived: boolean("archived").notNull().default(false),
    companyId: uuid("company_id").references(() => companies.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("inbox_user_msg_uq").on(t.userId, t.gmailMessageId),
    index("inbox_user_category_idx").on(t.userId, t.category, t.receivedAt),
  ],
);

export const senderMemory = pgTable(
  "sender_memory",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    domain: text("domain").notNull(),
    category: mailCategory("category").notNull(),
    outcome: mailOutcome("outcome"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.domain] })],
);

export const classificationFeedback = pgTable(
  "classification_feedback",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    category: mailCategory("category").notNull(),
    outcome: mailOutcome("outcome"),
    embedding: vector("embedding", { dimensions: 1536 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("feedback_user_idx").on(t.userId),
    index("feedback_embedding_idx").using("hnsw", t.embedding.op("vector_cosine_ops")),
  ],
);

export const userProfiles = pgTable("user_profiles", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  headline: text("headline").default("").notNull(),
  resumeText: text("resume_text").default("").notNull(),
  targetRoles: text("target_roles").default("").notNull(),
  signature: text("signature").default("").notNull(),
  followUpDays: integer("follow_up_days").default(5).notNull(),
  inboxSyncEnabled: boolean("inbox_sync_enabled").default(false).notNull(),
  inboxLastSyncedAt: timestamp("inbox_last_synced_at", { withTimezone: true }),
  // Set when Google stopped accepting the saved Gmail token; cleared when new tokens are saved.
  gmailNeedsReconnect: boolean("gmail_needs_reconnect").default(false).notNull(),
  // Facts the email prompt needs on their own. Filled from the resume scan; the user can edit them.
  phone: text("phone").default("").notNull(),
  city: text("city").default("").notNull(),
  currentRole: text("current_job").default("").notNull(),
  portfolioUrl: text("portfolio_url").default("").notNull(),
  skills: text("skills").default("").notNull(),
  // intern, fresher, experienced, or "" when not known.
  candidateType: text("candidate_type").default("").notNull(),
  // Automated sends stop until this time after bounces or a Gmail rate-limit error.
  automationPausedUntil: timestamp("automation_paused_until", { withTimezone: true }),
  automationPauseReason: text("automation_pause_reason"),
  // The earliest time the next automated send may go out (keeps a random gap between them).
  nextAutomatedSendAt: timestamp("next_automated_send_at", { withTimezone: true }),
  ...timestamps,
});

// checking: the resume gate is deciding. invalid_file, no_text, not_resume: rejected, file deleted.
// needs_confirmation: the gate wasn't sure; the user may confirm once.
export const resumeStatus = pgEnum("resume_status", [
  "awaiting_upload",
  "parsing",
  "parsed",
  "failed",
  "checking",
  "invalid_file",
  "no_text",
  "not_resume",
  "needs_confirmation",
]);

export type ResumeParsed = { headline: string; targetRoles: string; signature: string; facts: number };

// One row per uploaded resume. The file lives in ImageKit as a private file;
// we keep only its id and path, never a public link.
export const resumes = pgTable(
  "resumes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    mime: text("mime").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    imagekitFileId: text("imagekit_file_id"),
    filePath: text("file_path"),
    status: resumeStatus("status").default("awaiting_upload").notNull(),
    rawText: text("raw_text"),
    parsed: jsonb("parsed").$type<ResumeParsed>(),
    creditKey: text("credit_key"),
    error: text("error"),
    // What the resume gate decided. Only the type and confidence are kept, never content.
    docType: text("doc_type"),
    gateConfidence: real("gate_confidence"),
    gateReason: text("gate_reason"),
    overrideUsed: boolean("override_used").default(false).notNull(),
    ...timestamps,
  },
  (t) => [index("resumes_user_idx").on(t.userId, t.createdAt)],
);

export const runKind = pgEnum("run_kind", ["email_draft", "web_search", "import"]);
export const runStatus = pgEnum("run_status", ["queued", "running", "done", "failed"]);

// A slow action the user started and is waiting on (an AI draft, a web search).
// Inngest does the work; the browser polls GET /api/v1/runs/:id for the result.
export const backgroundRuns = pgTable(
  "background_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: runKind("kind").notNull(),
    status: runStatus("status").default("queued").notNull(),
    input: jsonb("input").$type<Record<string, unknown>>().notNull(),
    result: jsonb("result").$type<Record<string, unknown>>(),
    error: text("error"),
    creditKey: text("credit_key"),
    ...timestamps,
  },
  (t) => [index("background_runs_user_idx").on(t.userId, t.createdAt)],
);

// "lifetime" is no longer sold. Old Lifetime rows stay as they are and read as Power
// for good (see planFromDb); old payments keep it as their history.
export const plan = pgEnum("plan", ["free", "pro", "lifetime", "student", "power"]);

export const entitlements = pgTable("entitlements", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  plan: plan("plan").default("free").notNull(),

  periodEnd: timestamp("period_end", { withTimezone: true }),
  extraSite: integer("extra_site").default(0).notNull(),
  extraEmail: integer("extra_email").default(0).notNull(),
  // Old shared AI pool, from before drafts and resume scans were split. No longer read.
  extraAi: integer("extra_ai").default(0).notNull(),
  extraDraft: integer("extra_draft").default(0).notNull(),
  extraScan: integer("extra_scan").default(0).notNull(),
  ...timestamps,
});

export const paymentStatus = pgEnum("payment_status", ["created", "paid", "failed"]);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    plan: plan("plan").notNull(),
    amountPaise: integer("amount_paise").notNull(),
    currency: text("currency").default("INR").notNull(),
    razorpayOrderId: text("razorpay_order_id").notNull().unique(),
    razorpayPaymentId: text("razorpay_payment_id").unique(),
    status: paymentStatus("status").default("created").notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("payments_user_idx").on(t.userId)],
);

export const usageCounters = pgTable(
  "usage_counters",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    periodKey: text("period_key").notNull(),
    count: integer("count").default(0).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.periodKey] })],
);

export const companiesRelations = relations(companies, ({ many }) => ({
  contacts: many(contacts),
}));
export const contactsRelations = relations(contacts, ({ one }) => ({
  company: one(companies, { fields: [contacts.companyId], references: [companies.id] }),
}));
export const pipelineRelations = relations(pipelineEntries, ({ one, many }) => ({
  company: one(companies, { fields: [pipelineEntries.companyId], references: [companies.id] }),
  contact: one(contacts, { fields: [pipelineEntries.contactId], references: [contacts.id] }),
  activities: many(activities),
}));
export const activitiesRelations = relations(activities, ({ one }) => ({
  entry: one(pipelineEntries, { fields: [activities.entryId], references: [pipelineEntries.id] }),
}));

export const callbackStatus = pgEnum("callback_status", ["pending", "done", "dismissed"]);

export const callbacks = pgTable(
  "callbacks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    entryId: uuid("entry_id")
      .notNull()
      .references(() => pipelineEntries.id, { onDelete: "cascade" }),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    note: text("note").default("").notNull(),
    attempt: integer("attempt").default(1).notNull(),
    status: callbackStatus("status").default("pending").notNull(),
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("callbacks_user_due_idx").on(t.userId, t.status, t.dueAt)],
);

export const usageEvents = pgTable(
  "usage_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    meter: text("meter").$type<LedgerMeter>().notNull(),
    amount: integer("amount").default(1).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("usage_events_at_idx").on(t.createdAt), index("usage_events_user_at_idx").on(t.userId, t.createdAt)],
);

export const reservationStatus = pgEnum("reservation_status", ["reserved", "committed", "released"]);

// One row per credit taken. The counter in usage_counters moves with it; the row
// makes each refund happen at most once and lets a cron release abandoned ones.
export const creditReservations = pgTable(
  "credit_reservations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    meter: text("meter").$type<LedgerMeter>().notNull(),
    periodKey: text("period_key").notNull(),
    amount: integer("amount").notNull(),
    status: reservationStatus("status").default("reserved").notNull(),
    ...timestamps,
  },
  (t) => [index("credit_reservations_user_idx").on(t.userId), index("credit_reservations_status_idx").on(t.status, t.createdAt)],
);

export const memorySource = pgEnum("memory_source", ["resume", "note", "outcome", "manual"]);

export const userMemories = pgTable(
  "user_memories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    content: text("content").notNull(),
    source: memorySource("source").notNull(),
    embedding: vector("embedding", { dimensions: 1536 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("user_memories_user_content_uq").on(t.userId, t.content),
    index("user_memories_embedding_idx").using("hnsw", t.embedding.op("vector_cosine_ops")),
  ],
);

// Every change an admin makes to a user (plan, credits, block), for accountability.
// Plain ids, not foreign keys, so the record outlives either account.
export const adminActions = pgTable(
  "admin_actions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    adminUserId: text("admin_user_id").notNull(),
    adminEmail: text("admin_email").notNull(),
    targetUserId: text("target_user_id").notNull(),
    action: text("action").notNull(),
    detail: jsonb("detail").$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("admin_actions_target_idx").on(t.targetUserId, t.createdAt)],
);

// Addresses this user must never email again: they unsubscribed, said they aren't hiring, or rejected.
export const suppressionList = pgTable(
  "suppression_list",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    reason: text("reason").$type<"unsubscribe" | "not_hiring" | "rejected" | "bounced" | "manual">().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("suppression_user_email_uq").on(t.userId, t.email)],
);

// One row per outreach email sent, across all users, for the per-contact cap
// (at most 5 emails to one address in 30 days). Holds no message content.
export const contactOutreachLog = pgTable(
  "contact_outreach_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    address: text("address").notNull(),
    contactId: uuid("contact_id").references(() => contacts.id, { onDelete: "set null" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    emailId: uuid("email_id").references(() => emails.id, { onDelete: "set null" }),
    sentAt: timestamp("sent_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("outreach_log_address_idx").on(t.address, t.sentAt), uniqueIndex("outreach_log_email_uq").on(t.emailId)],
);

// A classified reply to an email Joblessly sent. Only the label, a short summary and the
// extracted fields are kept, never the mail body. Private to the user; never shared.
export const replyEvents = pgTable(
  "reply_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    emailId: uuid("email_id").references(() => emails.id, { onDelete: "set null" }),
    companyId: uuid("company_id").references(() => companies.id, { onDelete: "set null" }),
    gmailMessageId: text("gmail_message_id").notNull(),
    label: text("label").notNull(),
    summary: text("summary").default("").notNull(),
    extracted: jsonb("extracted").$type<{ phone: string | null; date_time: string | null; link: string | null; action_needed: string | null }>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("reply_events_user_msg_uq").on(t.userId, t.gmailMessageId), index("reply_events_email_idx").on(t.emailId)],
);

export const followUpStatus = pgEnum("follow_up_status", ["scheduled", "queued", "sent", "skipped"]);

// The one automatic follow-up per company: 3 days after the first email, in the same thread.
export const followUps = pgTable(
  "follow_ups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    originalEmailId: uuid("original_email_id")
      .notNull()
      .references(() => emails.id, { onDelete: "cascade" }),
    followUpEmailId: uuid("follow_up_email_id").references(() => emails.id, { onDelete: "set null" }),
    status: followUpStatus("status").default("scheduled").notNull(),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    skipReason: text("skip_reason"),
    ...timestamps,
  },
  (t) => [uniqueIndex("follow_ups_user_company_uq").on(t.userId, t.companyId)],
);

// ---- Job Alert Autopilot (behind GMAIL_SYNC_ENABLED) ----
// Job alerts from the user's chosen portals become a review queue of drafted emails.
// Only the extracted job fields are kept: never the mail body. Private to the user;
// nothing here is written to the shared companies or contacts tables by the parser.

export const JOB_PORTALS = ["linkedin", "naukri", "indeed", "foundit", "internshala"] as const;
export type JobPortal = (typeof JOB_PORTALS)[number];

export const autopilotSettings = pgTable("autopilot_settings", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  // The kill switch: off stops all processing at once.
  enabled: boolean("enabled").default(false).notNull(),
  // Always "review": every drafted email waits for the user's approval. No auto-send.
  mode: text("mode").$type<"review">().default("review").notNull(),
  portals: jsonb("portals").$type<JobPortal[]>().default([]).notNull(),
  dailyCap: integer("daily_cap").default(10).notNull(),
  minScore: integer("min_score").default(50).notNull(),
  // Hours in IST when approved Autopilot emails wait (start inclusive, end exclusive).
  quietStart: integer("quiet_start").default(22).notNull(),
  quietEnd: integer("quiet_end").default(8).notNull(),
  // For matching: the most experience a job may ask for, and the lowest yearly pay (INR).
  experienceYears: integer("experience_years"),
  salaryFloor: integer("salary_floor"),
  locations: text("locations").default("").notNull(),
  ...timestamps,
});

// One processed alert email: which mail it was and how many jobs it held. No body.
export const jobAlertSources = pgTable(
  "job_alert_sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    portal: text("portal").$type<JobPortal>().notNull(),
    gmailMessageId: text("gmail_message_id").notNull(),
    jobsFound: integer("jobs_found").default(0).notNull(),
    parsedBy: text("parsed_by").$type<"parser" | "ai" | "none">().default("none").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("job_alert_sources_user_msg_uq").on(t.userId, t.gmailMessageId)],
);

export const jobPostingStatus = pgEnum("job_posting_status", ["new", "skipped", "enriching", "ready", "drafted", "sent", "failed"]);

export const jobPostings = pgTable(
  "job_postings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    sourceId: uuid("source_id").references(() => jobAlertSources.id, { onDelete: "set null" }),
    portal: text("portal").$type<JobPortal>().notNull(),
    role: text("role").notNull(),
    companyName: text("company_name").notNull(),
    location: text("location").default("").notNull(),
    salaryMin: integer("salary_min"),
    salaryMax: integer("salary_max"),
    salaryPeriod: text("salary_period").$type<"year" | "month">(),
    experienceMin: integer("experience_min"),
    experienceMax: integer("experience_max"),
    jobUrl: text("job_url"),
    // sha256 of user, company, role and location: the same job from two alerts is kept once.
    dedupeHash: text("dedupe_hash").notNull(),
    status: jobPostingStatus("status").default("new").notNull(),
    statusReason: text("status_reason"),
    matchScore: integer("match_score").default(0).notNull(),
    companyId: uuid("company_id").references(() => companies.id, { onDelete: "set null" }),
    emailId: uuid("email_id").references(() => emails.id, { onDelete: "set null" }),
    // Credits taken for this job and not yet handed to the crawl or the draft run.
    siteCredit: text("site_credit"),
    draftCredit: text("draft_credit"),
    // When this job started using credits: counts toward the plan's monthly Autopilot jobs.
    processedAt: timestamp("processed_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("job_postings_user_hash_uq").on(t.userId, t.dedupeHash),
    index("job_postings_user_status_idx").on(t.userId, t.status, t.createdAt),
    index("job_postings_user_processed_idx").on(t.userId, t.processedAt),
  ],
);

// ---- Company Directory (Pro and Power) ----
// The directory is the shared companies and contacts tables. These tables hold counts,
// takedowns and per-user events only. No Gmail-derived data is ever written here
// (a test checks that no mailbox-reading module imports the directory writers).

/** Counts per company, recomputed nightly. Shown only when at least 3 users contributed. */
export const directorySignals = pgTable("directory_signals", {
  companyId: uuid("company_id")
    .primaryKey()
    .references(() => companies.id, { onDelete: "cascade" }),
  distinctUsers30d: integer("distinct_users_30d").default(0).notNull(),
  outreach30d: integer("outreach_30d").default(0).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/** A company asked to be removed. Honoured takedowns hide the company and remove its contacts. */
export const directoryTakedowns = pgTable(
  "directory_takedowns",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    domain: text("domain").notNull(),
    requestedBy: text("requested_by").references(() => user.id, { onDelete: "set null" }),
    reason: text("reason").default("").notNull(),
    status: text("status").$type<"pending" | "honored" | "rejected">().default("pending").notNull(),
    requestedAt: timestamp("requested_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("directory_takedowns_domain_idx").on(t.domain, t.status)],
);

/** "Wrong contact" reports, one per user per contact. Two reports mark the contact stale. */
export const directoryReports = pgTable(
  "directory_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    contactId: uuid("contact_id")
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    reason: text("reason").default("").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("directory_reports_user_contact_uq").on(t.userId, t.contactId)],
);

/** Companies a user added from the directory (no credit; capped per month). Private. */
export const directoryAdds = pgTable(
  "directory_adds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("directory_adds_user_company_uq").on(t.userId, t.companyId), index("directory_adds_user_idx").on(t.userId, t.createdAt)],
);

/** Upgrade teaser events. Private to the user. */
export const teaserEvents = pgTable(
  "teaser_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    event: text("event").$type<"teaser_viewed" | "teaser_dismissed" | "upgrade_clicked">().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("teaser_events_user_idx").on(t.userId, t.createdAt)],
);
