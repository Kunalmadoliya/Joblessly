import { cron } from "inngest";
import { fanOutInboxSync, recrawlStaleCompanies, remindFollowUps } from "@/server/modules/maintenance/maintenance.service";
import { cleanUpResumeStorage } from "@/server/modules/resume/resume.service";
import { releaseAbandonedReservations } from "@/server/modules/billing/billing.service";
import { refreshDirectory, reverifyContacts } from "@/server/modules/directory/directory.service";
import { purgeOldInboundEmails } from "@/server/modules/inbound/inbound.service";
import { inngest } from "../client";

export const inboxFanout = inngest.createFunction(
  { id: "inbox-fanout", triggers: [cron("*/10 * * * *")] },
  async ({ step }) => step.run("fan-out", () => fanOutInboxSync()),
);

export const followUpReminders = inngest.createFunction(
  { id: "follow-up-reminders", triggers: [cron("0 * * * *")] },
  async ({ step }) => step.run("remind", () => remindFollowUps()),
);

export const recrawlStale = inngest.createFunction(
  { id: "recrawl-stale", triggers: [cron("TZ=Asia/Kolkata 0 3 * * *")] },
  async ({ step }) => step.run("recrawl", () => recrawlStaleCompanies()),
);

export const releaseAbandonedCredits = inngest.createFunction(
  { id: "release-abandoned-credits", triggers: [cron("15 * * * *")] },
  async ({ step }) => step.run("release", () => releaseAbandonedReservations()),
);

export const cleanResumeStorage = inngest.createFunction(
  { id: "clean-resume-storage", triggers: [cron("45 * * * *")] },
  async ({ step }) => step.run("clean", () => cleanUpResumeStorage()),
);

export const purgeInboundMail = inngest.createFunction(
  { id: "purge-inbound-mail", triggers: [cron("50 * * * *")] },
  async ({ step }) => step.run("purge", () => purgeOldInboundEmails()),
);

export const directoryNightly = inngest.createFunction(
  { id: "directory-nightly", triggers: [cron("TZ=Asia/Kolkata 30 2 * * *")] },
  async ({ step }) => step.run("refresh", () => refreshDirectory()),
);

export const directoryReverify = inngest.createFunction(
  { id: "directory-reverify", triggers: [cron("TZ=Asia/Kolkata 0 4 * * 0")] },
  async ({ step }) => step.run("reverify", () => reverifyContacts()),
);
