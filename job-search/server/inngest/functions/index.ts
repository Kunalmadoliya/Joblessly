import { jobAlertIngest, jobEnrich } from "./autopilot";
import { callbackReminder } from "./callback-reminder";
import { crawlCompany } from "./crawl-company";
import { draftEmail } from "./draft-email";
import { followUp } from "./follow-up";
import { inboxSync } from "./inbox-sync";
import { cleanResumeStorage, directoryNightly, directoryReverify, followUpReminders, inboxFanout, recrawlStale, releaseAbandonedCredits } from "./maintenance";
import { handlePayment } from "./handle-payment";
import { importSheet } from "./import-sheet";
import { parseResume } from "./parse-resume";
import { purgeAccount } from "./purge-account";
import { sendEmail } from "./send-email";
import { webContactSearch } from "./web-contact-search";

// Every background function. Add new ones here so /api/inngest serves them.
export const functions = [crawlCompany, draftEmail, webContactSearch, sendEmail, inboxSync, callbackReminder, parseResume, inboxFanout, followUpReminders, recrawlStale, releaseAbandonedCredits, cleanResumeStorage, purgeAccount, handlePayment, importSheet, followUp, jobAlertIngest, jobEnrich, directoryNightly, directoryReverify];
