export type Guide = { slug: string; title: string; description: string; summary: string; published: string; updated: string };

/** Every guide on the site. The guides page, the sitemap and each guide's search tags all read from here. */
export const GUIDES = {
  findEmail: {
    slug: "find-hr-email",
    title: "How to find a company’s HR email",
    description: "Six ways to find the HR or careers email of a company in India, which addresses reach the hiring team, and how to tell a real one from a scam.",
    summary: "Six places to look, in the order that saves you the most time.",
    published: "2027-01-01",
    updated: "2027-01-01",
  },
  callHr: {
    slug: "call-hr-as-a-fresher",
    title: "How to call HR for a job as a fresher",
    description: "What to say when you call a company for a job as a fresher: scripts in English and Hindi, answers to common replies, and what to do after the call.",
    summary: "Word-for-word scripts, and what to say when they reply “just email us”.",
    published: "2027-01-01",
    updated: "2027-01-01",
  },
  coldEmail: {
    slug: "cold-email-to-hr",
    title: "Cold email to HR: templates for freshers",
    description: "Four short email templates for freshers asking HR for a job or internship, with subject lines, a before and after example, and a checklist.",
    summary: "Four short templates, good subject lines, and one weak email fixed.",
    published: "2027-01-01",
    updated: "2027-01-01",
  },
  followUp: {
    slug: "follow-up-email-to-hr",
    title: "Follow-up email to HR: when and what to send",
    description: "How many days to wait before you follow up with HR after an email, an application or an interview, with four templates you can copy.",
    summary: "How long to wait in each situation, and when to stop.",
    published: "2027-01-01",
    updated: "2027-01-01",
  },
} satisfies Record<string, Guide>;

export const guidePath = (g: Guide) => `/guides/${g.slug}`;
