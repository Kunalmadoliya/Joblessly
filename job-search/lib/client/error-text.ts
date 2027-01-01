import { ApiError } from "./api";

export type ErrorText = { title: string; detail: string; action?: { label: string; href: string } };

const PROFILE = { label: "Go to Profile", href: "/app/settings" };
const PLANS = { label: "See plans", href: "/app/billing" };
const GMAIL = { label: "Open Emails", href: "/app/emails" };

const BY_CODE: Record<string, Omit<ErrorText, "detail">> = {
  resume_needed: { title: "Upload your resume first", action: { label: "Upload resume", href: "/app/settings" } },
  no_resume: { title: "No resume to attach", action: PROFILE },
  quota_exceeded: { title: "You've reached your limit", action: PLANS },
  daily_send_cap: { title: "That's all for today" },
  hourly_send_cap: { title: "Let's slow down a little" },
  saved_companies_full: { title: "Your list is full", action: PLANS },
  feature_locked: { title: "Not in your plan yet", action: PLANS },
  gmail_not_connected: { title: "Gmail needs a look", action: GMAIL },
  recently_emailed: { title: "You emailed them recently" },
  contact_busy: { title: "Try another contact" },
  suppressed: { title: "They asked not to be emailed" },
};

/** What to tell the person: a short title, the reason, and the one thing that fixes it when there is one. */
export function errorText(err: unknown): ErrorText {
  if (err instanceof ApiError) {
    const known = err.code ? BY_CODE[err.code] : undefined;
    if (known) return { ...known, detail: err.message };
    if (err.status === 429) return { title: "Let's slow down a little", detail: err.message };
    if (err.status >= 500) return { title: "That didn't go through", detail: err.message };
    return { title: "That didn't work", detail: err.message };
  }
  // fetch() throws a TypeError when it can't reach the server at all.
  if (err instanceof TypeError) return { title: "You seem to be offline", detail: "Check your connection and try again." };
  return { title: "That didn't work", detail: err instanceof Error && err.message ? err.message : "Try again in a minute." };
}
