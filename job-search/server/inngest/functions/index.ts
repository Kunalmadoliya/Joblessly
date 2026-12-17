import { callbackReminder } from "./callback-reminder";
import { crawlCompany } from "./crawl-company";
import { inboxSync } from "./inbox-sync";
import { followUpReminders, inboxFanout, recrawlStale } from "./maintenance";
import { parseResume } from "./parse-resume";
import { sendEmail } from "./send-email";

// Every background function. Add new ones here so /api/inngest serves them.
export const functions = [crawlCompany, sendEmail, inboxSync, callbackReminder, parseResume, inboxFanout, followUpReminders, recrawlStale];
