import {
  extractJobs,
  claimJob,
  failJob,
  finishJobDraft,
  saveAlertJobs,
  startJobDraft,
} from "@/server/modules/autopilot/autopilot.service";
import {deleteInboundEmail} from "@/server/modules/inbound/inbound.repository";
import {inngest} from "../client";
import {
  cancelOnAccountDeleted,
  jobAlertReceived,
  jobPostingQueued,
  jobPostingQueuedData,
} from "../events";
import {crawlCompany} from "./crawl-company";
import {draftEmail} from "./draft-email";

export const jobAlertIngest = inngest.createFunction(
  {
    id: "job-alert-ingest",
    triggers: [jobAlertReceived],
    cancelOn: cancelOnAccountDeleted,
    retries: 2,
    concurrency: {key: "event.data.userId", limit: 1},
  },
  async ({event, step}) => {
    const {userId, gmailMessageId, portal, inboundId} = event.data;
    const {jobs, parsedBy} = await step.run("parse", () =>
      extractJobs(userId, gmailMessageId, portal, inboundId),
    );
    const ids = await step.run("save", () =>
      saveAlertJobs(userId, gmailMessageId, portal, jobs, parsedBy),
    );
    if (inboundId)
      await step.run("forget-mail", () =>
        deleteInboundEmail(userId, inboundId),
      );
    if (ids.length) {
      await step.sendEvent(
        "queue-jobs",
        ids.map((postingId) =>
          jobPostingQueued.create(
            {userId, postingId},
            {id: `job-${postingId}`},
          ),
        ),
      );
    }
    return {found: jobs.length, queued: ids.length};
  },
);

export const jobEnrich = inngest.createFunction(
  {
    id: "job-enrich",
    triggers: [jobPostingQueued],
    cancelOn: cancelOnAccountDeleted,
    retries: 2,
    concurrency: {key: "event.data.userId", limit: 1},
    onFailure: async ({event, error}) => {
      const {userId, postingId} = jobPostingQueuedData.parse(
        event.data.event.data,
      );
      await failJob(userId, postingId, error.message);
    },
  },
  async ({event, step}) => {
    const {userId, postingId} = event.data;
    const claim = await step.run("claim", () => claimJob(userId, postingId));
    if (!claim.go) return {skipped: claim.reason};

    try {
      await step.invoke("crawl", {
        function: crawlCompany,
        data: {
          jobId: claim.crawlJobId,
          userId,
          query: claim.query,
          credit: claim.siteCredit,
        },
      });
    } catch {
      await step.run("crawl-failed", () =>
        failJob(
          userId,
          postingId,
          `Couldn't find ${claim.query}'s website or contacts.`,
        ),
      );
      return {failed: "crawl"};
    }

    const runId = await step.run("start-draft", () =>
      startJobDraft(userId, postingId, claim.crawlJobId),
    );
    if (!runId) return {failed: "contact"};
    try {
      await step.invoke("draft", {function: draftEmail, data: {runId, userId}});
    } catch {}
    await step.run("finish", () => finishJobDraft(userId, postingId, runId));
    return {done: true};
  },
);
