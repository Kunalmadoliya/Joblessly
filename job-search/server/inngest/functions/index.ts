import { callbackReminder } from "./callback-reminder";
import { crawlCompany } from "./crawl-company";
import { draftEmail } from "./draft-email";
import { inboxSync } from "./inbox-sync";
import { followUpReminders, inboxFanout, recrawlStale, releaseAbandonedCredits } from "./maintenance";
import { parseResume } from "./parse-resume";
import { sendEmail } from "./send-email";
import { webContactSearch } from "./web-contact-search";

// Every background function. Add new ones here so /api/inngest serves them.
export const functions = [crawlCompany, draftEmail, webContactSearch, sendEmail, inboxSync, callbackReminder, parseResume, inboxFanout, followUpReminders, recrawlStale, releaseAbandonedCredits];
