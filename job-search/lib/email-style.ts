import { z } from "zod";
import type { PlanId } from "@/lib/billing/plans";

export const TEMPLATE_IDS = ["simple", "short", "warm", "formal", "project", "founder"] as const;
export type TemplateId = (typeof TEMPLATE_IDS)[number];

export type EmailTemplate = {
  id: TemplateId;
  name: string;
  hint: string;
  /** The smallest plan that can use it. */
  plan: PlanId;
  words: { min: number; max: number };
  greeting: string;
  signOff: string;
  rules: string[];
  /** Written for the made-up candidate in the prompt. It is the prompt's example and the preview people see. */
  sample: { subject: string; body: string; usedFacts: string[] };
};

const END = "Aarav Mehta\n+91-XXXXXXXXXX";

export const EMAIL_TEMPLATES: Record<TemplateId, EmailTemplate> = {
  simple: {
    id: "simple",
    name: "Just write it",
    hint: "Clear and safe for any company",
    plan: "free",
    words: { min: 70, max: 120 },
    greeting: "Hello Sir/Ma'am,",
    signOff: "Thank you,",
    rules: ["Simple, confident, natural English.", "Order: who the candidate is and the role, proof of work, portfolio, request."],
    sample: {
      subject: "Backend Engineer application - Aarav Mehta",
      body: `Hello Sir/Ma'am,\n\nI'm Aarav, a Backend Engineer, and I'm interested in a Backend Engineer role at Northwind Logistics Private Limited.\n\nI have completed 2 freelance projects and have internship experience at Fernhill Software. I build products end to end, from frontend UI to backend APIs and databases, and have shipped 3 web apps.\n\nYou can see my work here: https://aarav.dev\n\nIf you have a relevant opening, I'd be glad to have a short chat. I've attached my resume.\n\nThank you,\n${END}`,
      usedFacts: ["Backend Engineer", "2 freelance projects", "Internship at Fernhill Software", "shipped 3 web apps"],
    },
  },
  short: {
    id: "short",
    name: "Short and exact",
    hint: "Only the facts, read in 15 seconds",
    plan: "free",
    words: { min: 40, max: 70 },
    greeting: "Hello,",
    signOff: "Thanks,",
    rules: ["Short sentences. One fact per sentence. No filler and no small talk.", "Use only the two strongest facts.", "End with one plain request."],
    sample: {
      subject: "Backend Engineer - Aarav Mehta",
      body: `Hello,\n\nI'm Aarav, a Backend Engineer. I'd like to work at Northwind Logistics Private Limited.\n\nI have shipped 3 web apps and completed 2 freelance projects.\n\nMy work: https://aarav.dev\n\nIf you are hiring, I can talk this week. My resume is attached.\n\nThanks,\n${END}`,
      usedFacts: ["Backend Engineer", "shipped 3 web apps", "2 freelance projects"],
    },
  },
  warm: {
    id: "warm",
    name: "Warm",
    hint: "Friendly, with a soft request",
    plan: "student",
    words: { min: 70, max: 120 },
    greeting: "Hello, I hope your week is going well.",
    signOff: "Warm regards,",
    rules: ["Friendly and polite, like a message to a helpful senior. Contractions are fine.", "Thank the reader for their time once.", "Make the request easy to say no to.", "Warm is not flattery: never praise the company."],
    sample: {
      subject: "Hello from Aarav, a Backend Engineer",
      body: `Hello, I hope your week is going well.\n\nI'm Aarav, a Backend Engineer, and I'd love to be part of the team at Northwind Logistics Private Limited.\n\nSo far I've shipped 3 web apps and completed 2 freelance projects, and I learned a lot during my internship at Fernhill Software. I enjoy taking a product all the way from the first screen to the database.\n\nHere is my work, if you'd like a look: https://aarav.dev\n\nIf there is a role that fits, I'd be happy to chat whenever it suits you. My resume is attached. Thank you for taking the time to read this.\n\nWarm regards,\n${END}`,
      usedFacts: ["Backend Engineer", "shipped 3 web apps", "2 freelance projects", "Internship at Fernhill Software"],
    },
  },
  formal: {
    id: "formal",
    name: "Formal",
    hint: "For banks, large firms and government",
    plan: "student",
    words: { min: 70, max: 120 },
    greeting: "Dear Sir/Ma'am,",
    signOff: "Yours sincerely,",
    rules: ["Formal and respectful. No contractions and no casual words.", "Full sentences in a traditional order.", "Make the request in one polite sentence."],
    sample: {
      subject: "Application for Backend Engineer - Aarav Mehta",
      body: `Dear Sir/Ma'am,\n\nMy name is Aarav Mehta and I am a Backend Engineer. I would like to apply for the position of Backend Engineer at Northwind Logistics Private Limited.\n\nI have completed an internship at Fernhill Software and 2 freelance projects. I have also shipped 3 web apps, and I have handled the interface, the backend and the database in my work.\n\nMy portfolio is available here: https://aarav.dev\n\nI have attached my resume for your review. I would be grateful for the opportunity to discuss a suitable opening.\n\nYours sincerely,\n${END}`,
      usedFacts: ["Backend Engineer", "Internship at Fernhill Software", "2 freelance projects", "shipped 3 web apps"],
    },
  },
  project: {
    id: "project",
    name: "Project first",
    hint: "Opens with your best work",
    plan: "pro",
    words: { min: 50, max: 90 },
    greeting: "Hello,",
    signOff: "Thank you,",
    rules: ["The first sentence after the greeting is the candidate's strongest project or result, with its number if one is given.", "Put the portfolio link right after it.", "Introduce the candidate and the role only after the proof."],
    sample: {
      subject: "3 shipped web apps - Aarav, Backend Engineer",
      body: `Hello,\n\nI have shipped 3 web apps, each built end to end from the UI to the database. You can try them here: https://aarav.dev\n\nI'm Aarav, a Backend Engineer with internship experience at Fernhill Software and 2 freelance projects completed. I'd like to do the same kind of work at Northwind Logistics Private Limited.\n\nIf you have a Backend Engineer opening, I'd be glad to walk you through one of them. My resume is attached.\n\nThank you,\n${END}`,
      usedFacts: ["shipped 3 web apps", "Backend Engineer", "Internship at Fernhill Software", "2 freelance projects"],
    },
  },
  founder: {
    id: "founder",
    name: "Startup founder",
    hint: "Direct, for a small team",
    plan: "pro",
    words: { min: 45, max: 80 },
    greeting: "Hi,",
    signOff: "Thanks,",
    rules: ["Write to a busy founder: direct, plain and human.", "If what_they_do is given, mention in one clause which part of it the candidate could work on. Never praise it.", "Show that the candidate can own work from start to finish.", "End with a small, clear ask, such as a 10-minute call."],
    sample: {
      subject: "Backend Engineer who ships end to end",
      body: `Hi,\n\nI'm Aarav, a Backend Engineer. I can take a feature from the first screen to the database on my own, and I have shipped 3 web apps that way.\n\nI'd like to help build the product at Northwind Logistics Private Limited. Before this I did 2 freelance projects.\n\nMy work: https://aarav.dev\n\nCould we do a 10-minute call this week? My resume is attached.\n\nThanks,\n${END}`,
      usedFacts: ["Backend Engineer", "shipped 3 web apps", "2 freelance projects"],
    },
  },
};

const RANK: Record<PlanId, number> = { free: 0, student: 1, pro: 2, power: 3 };
export const templatesFor = (plan: PlanId): TemplateId[] => TEMPLATE_IDS.filter((t) => RANK[EMAIL_TEMPLATES[t].plan] <= RANK[plan]);

export const ADJUSTMENTS = ["shorter", "warmer", "formal"] as const;
export type Adjustment = (typeof ADJUSTMENTS)[number];
/** The template that makes a one-time change permanent. */
export const ADJUSTMENT: Record<Adjustment, { label: string; template: TemplateId; rule: string }> = {
  shorter: { label: "Shorter", template: "short", rule: "Make it clearly shorter. Keep only the two strongest facts." },
  warmer: { label: "Warmer", template: "warm", rule: "Make it friendlier and softer, without flattery." },
  formal: { label: "More formal", template: "formal", rule: "Make it more formal and respectful. No contractions." },
};
export const SHORTER_WORDS = { min: 35, max: 60 };

export const emailStyleInput = z.object({
  template: z.enum(TEMPLATE_IDS),
  describe: z.string().trim().max(400, "Keep it under 400 characters."),
  greeting: z.string().trim().max(80, "Keep it under 80 characters."),
  signOff: z.string().trim().max(40, "Keep it under 40 characters.").regex(/^[^\n]*$/, "Use one line."),
  always: z.string().trim().max(300, "Keep it under 300 characters."),
  never: z.string().trim().max(300, "Keep it under 300 characters."),
  sample: z.string().trim().max(3000, "Keep it under 3,000 characters."),
  learnFromSent: z.boolean(),
});
export type EmailStyle = z.infer<typeof emailStyleInput>;
/** What AI worked out about how someone writes. `key` changes when there is something new to read. */
export type LearnedStyle = { key: string; notes: string[]; emails: number };

export const DEFAULT_STYLE: EmailStyle = { template: "simple", describe: "", greeting: "", signOff: "", always: "", never: "", sample: "", learnFromSent: false };
export const readStyle = (saved: Partial<EmailStyle> | null | undefined): EmailStyle => ({ ...DEFAULT_STYLE, ...saved });
