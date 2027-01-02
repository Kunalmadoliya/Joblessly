import type { EmailStyle, LearnedStyle } from "@/lib/email-style";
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
    idempotencyKey: text("idempotency_key").unique(),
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
    /** Empty for an email written from scratch, which belongs to no company. */
    companyId: uuid("company_id").references(() => companies.id, { onDelete: "cascade" }),
    toAddress: text("to_address").notNull(),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    /** The draft as AI wrote it, to tell what the user changed. */
    aiBody: text("ai_body"),
    status: emailStatus("status").default("draft").notNull(),
    regenerations: integer("regenerations").default(0).notNull(),
    usedFacts: jsonb("used_facts").$type<string[]>(),
    skippedBecauseMissing: jsonb("skipped_because_missing").$type<string[]>(),
    kind: text("kind").$type<"manual" | "follow_up" | "autopilot">().default("manual").notNull(),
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
  gmailNeedsReconnect: boolean("gmail_needs_reconnect").default(false).notNull(),
  phone: text("phone").default("").notNull(),
  city: text("city").default("").notNull(),
  currentRole: text("current_job").default("").notNull(),
  portfolioUrl: text("portfolio_url").default("").notNull(),
  skills: text("skills").default("").notNull(),
  candidateType: text("candidate_type").default("").notNull(),
  emailStyle: jsonb("email_style").$type<EmailStyle>(),
  styleLearned: jsonb("style_learned").$type<LearnedStyle>(),
  automationPausedUntil: timestamp("automation_paused_until", { withTimezone: true }),
  automationPauseReason: text("automation_pause_reason"),
  nextAutomatedSendAt: timestamp("next_automated_send_at", { withTimezone: true }),
  ...timestamps,
});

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

export const plan = pgEnum("plan", ["free", "pro", "lifetime", "student", "power"]);

export const entitlements = pgTable("entitlements", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  plan: plan("plan").default("free").notNull(),

  periodEnd: timestamp("period_end", { withTimezone: true }),
  extraSite: integer("extra_site").default(0).notNull(),
  extraEmail: integer("extra_email").default(0).notNull(),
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

export const JOB_PORTALS = ["linkedin", "naukri", "indeed", "foundit", "internshala"] as const;
export type JobPortal = (typeof JOB_PORTALS)[number];
/** Any other job site: one we know by name only, or one the person added. */
export type AlertPortal = JobPortal | "other";

export const autopilotSettings = pgTable("autopilot_settings", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  enabled: boolean("enabled").default(false).notNull(),
  mode: text("mode").$type<"review">().default("review").notNull(),
  portals: jsonb("portals").$type<JobPortal[]>().default([]).notNull(),
  dailyCap: integer("daily_cap").default(10).notNull(),
  minScore: integer("min_score").default(50).notNull(),
  quietStart: integer("quiet_start").default(22).notNull(),
  quietEnd: integer("quiet_end").default(8).notNull(),
  experienceYears: integer("experience_years"),
  salaryFloor: integer("salary_floor"),
  locations: text("locations").default("").notNull(),
  ...timestamps,
});

export const jobAlertSources = pgTable(
  "job_alert_sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    portal: text("portal").$type<AlertPortal>().notNull(),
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
    portal: text("portal").$type<AlertPortal>().notNull(),
    role: text("role").notNull(),
    companyName: text("company_name").notNull(),
    location: text("location").default("").notNull(),
    salaryMin: integer("salary_min"),
    salaryMax: integer("salary_max"),
    salaryPeriod: text("salary_period").$type<"year" | "month">(),
    experienceMin: integer("experience_min"),
    experienceMax: integer("experience_max"),
    jobUrl: text("job_url"),
    dedupeHash: text("dedupe_hash").notNull(),
    status: jobPostingStatus("status").default("new").notNull(),
    statusReason: text("status_reason"),
    matchScore: integer("match_score").default(0).notNull(),
    companyId: uuid("company_id").references(() => companies.id, { onDelete: "set null" }),
    emailId: uuid("email_id").references(() => emails.id, { onDelete: "set null" }),
    siteCredit: text("site_credit"),
    draftCredit: text("draft_credit"),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("job_postings_user_hash_uq").on(t.userId, t.dedupeHash),
    index("job_postings_user_status_idx").on(t.userId, t.status, t.createdAt),
    index("job_postings_user_processed_idx").on(t.userId, t.processedAt),
  ],
);

export const directorySignals = pgTable("directory_signals", {
  companyId: uuid("company_id")
    .primaryKey()
    .references(() => companies.id, { onDelete: "cascade" }),
  distinctUsers30d: integer("distinct_users_30d").default(0).notNull(),
  outreach30d: integer("outreach_30d").default(0).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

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

export const inboundAliases = pgTable("inbound_aliases", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  forwardingCode: text("forwarding_code"),
  forwardingLink: text("forwarding_link"),
  lastReceivedAt: timestamp("last_received_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const inboundEmails = pgTable(
  "inbound_emails",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    portal: text("portal").$type<JobPortal>().notNull(),
    messageId: text("message_id").notNull(),
    html: text("html").notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("inbound_emails_user_msg_uq").on(t.userId, t.messageId), index("inbound_emails_received_idx").on(t.receivedAt)],
);
