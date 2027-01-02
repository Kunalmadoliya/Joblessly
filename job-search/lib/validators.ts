import { z } from "zod";
import { ADJUSTMENTS, MAX_FACTS, TEMPLATE_IDS, type EmailStyle } from "@/lib/email-style";

export const searchInput = z.object({
  query: z.string().trim().min(2, "Type at least 2 characters.").max(120, "Keep it under 120 characters."),
});

export const pipelineStatus = z.enum(["to_call", "called", "awaiting", "selected", "rejected"]);

export const pipelinePatch = z
  .object({
    status: pipelineStatus.optional(),
    notes: z.string().max(4000).optional(),
    nextFollowUpAt: z.iso.datetime().nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Nothing to update.");

export const activityInput = z.object({
  kind: z.enum(["call", "note"]),
  body: z.string().trim().min(1, "Write what happened.").max(2000),
  noAnswer: z.boolean().optional(),
  callBackInMinutes: z.number().int().min(5).max(60 * 24 * 14).optional(),
});

export const callbackInput = z.object({
  inMinutes: z.number().int().min(5, "Pick at least 5 minutes.").max(60 * 24 * 14),
  note: z.string().max(300).default(""),
});

export const callbackAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("done") }),
  z.object({ action: z.literal("dismiss") }),
  z.object({ action: z.literal("snooze"), inMinutes: z.number().int().min(5).max(60 * 24 * 14) }),
]);

export const adminPlanInput = z.object({
  plan: z.enum(["free", "student", "pro", "power"]),
  days: z.number().int().min(1).max(365).default(30),
});

export const draftInput = z.object({
  companyId: z.uuid(),
  /** A saved email to rewrite. Without it, the open draft for this company and address is used. */
  emailId: z.uuid().optional(),
  /** The facts the user ticked. Left out when they didn't touch them. */
  factIds: z.array(z.uuid()).max(MAX_FACTS, `Pick up to ${MAX_FACTS} facts.`).optional(),
  toAddress: z.email("Enter a valid email address."),
  instructions: z.string().max(500).optional(),
  targetRole: z.string().trim().max(80).optional(),
  jobPosting: z.string().trim().max(4000, "Keep the job description under 4,000 characters.").optional(),
  attachResume: z.boolean().optional(),
  adjust: z.enum(ADJUSTMENTS).optional(),
  /** The email as it is on screen, when AI should change it instead of writing a new one. */
  currentBody: z.string().max(4000).optional(),
});

export const emailStyleInput = z.object({
  template: z.enum(TEMPLATE_IDS),
  describe: z.string().trim().max(400, "Keep it under 400 characters."),
  greeting: z.string().trim().max(80, "Keep it under 80 characters."),
  signOff: z.string().trim().max(40, "Keep it under 40 characters.").regex(/^[^\n]*$/, "Use one line."),
  always: z.string().trim().max(300, "Keep it under 300 characters."),
  never: z.string().trim().max(300, "Keep it under 300 characters."),
  sample: z.string().trim().max(3000, "Keep it under 3,000 characters."),
  learnFromSent: z.boolean(),
}) satisfies z.ZodType<EmailStyle>;

export const sendInput = z.object({
  toAddress: z.email("Enter a valid email address."),
  subject: z.string().trim().min(3, "Add a subject.").max(140),
  body: z.string().trim().min(20, "The email is too short to send.").max(4000),
  attachResume: z.boolean().optional(),
});

export const emailEditInput = sendInput.omit({ attachResume: true });

export const profileInput = z.object({
  name: z.string().trim().min(2, "Add your full name.").max(80, "Keep your name under 80 characters."),
  headline: z.string().max(160),
  resumeText: z.string().max(12000),
  targetRoles: z.string().max(300),
  signature: z.string().max(500),
  followUpDays: z.number().int().min(1).max(30),
  phone: z.string().trim().max(40).regex(/^$|^\+?[\d\s()-]{7,}$/, "Enter a phone number, like +91 98765 43210.").optional(),
  city: z.string().trim().max(80).optional(),
  currentRole: z.string().trim().max(160).optional(),
  portfolioUrl: z.string().trim().max(300).regex(/^$|^https:\/\/\S+$/i, "Use a full link that starts with https://").optional(),
  skills: z.string().trim().max(400).optional(),
  candidateType: z.enum(["", "intern", "fresher", "experienced"]).optional(),
});

export const mailCategory = z.enum(["company_reply", "job_alert", "noise", "unknown"]);
export const mailOutcome = z.enum(["selected", "interview", "assessment", "rejected", "auto_ack", "info_request", "other"]);
export const inboxCorrection = z.object({ category: mailCategory, outcome: mailOutcome.nullable() });

export const orderInput = z.object({ plan: z.enum(["student", "pro", "power"]) });
export const verifyInput = z.object({
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().regex(/^[a-f0-9]{64}$/),
});

export const importRow = z.object({
  company: z.string().trim().min(1).max(120),
  domain: z.string().trim().max(200).optional(),
  phone: z.string().trim().max(40).optional(),
  email: z.email().optional().or(z.literal("").transform(() => undefined)),
  notes: z.string().max(1000).optional(),
});
export type ImportRow = z.infer<typeof importRow>;

export const profileFormInput = profileInput.required();

export const JOB_PORTAL_IDS = ["linkedin", "naukri", "indeed", "foundit", "internshala"] as const;

export const autopilotSettingsInput = z.object({
  enabled: z.boolean(),
  portals: z.array(z.enum(JOB_PORTAL_IDS)).max(5),
  dailyCap: z.number().int().min(1).max(30),
  minScore: z.number().int().min(0).max(100),
  quietStart: z.number().int().min(0).max(23),
  quietEnd: z.number().int().min(0).max(23),
  experienceYears: z.number().int().min(0).max(40).nullable(),
  salaryFloor: z.number().int().min(0).max(100_000_000).nullable(),
  locations: z.string().trim().max(200),
});

export const autopilotJobsView = z.enum(["review", "working", "done", "all"]).default("review");

export const mailReplyInput = z.object({
  body: z.string().trim().min(1, "Write a reply first.").max(20_000),
});

export const mailSendInput = z.object({
  to: z.email("Enter one email address."),
  subject: z.string().trim().min(1, "Add a subject.").max(200),
  body: z.string().trim().min(1, "Write your email first.").max(20_000),
});
