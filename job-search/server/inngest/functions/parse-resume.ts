import { NonRetriableError } from "inngest";
import {
  buildProfileFromResume,
  extractResumeText,
  failResumeParse,
  removeOlderResumes,
  UnreadableResume,
} from "@/server/modules/resume/resume.service";
import { inngest } from "../client";
import { cancelOnAccountDeleted, resumeUploaded, resumeUploadedData } from "../events";

export const parseResume = inngest.createFunction(
  {
    id: "parse-resume",
    triggers: [resumeUploaded],
    cancelOn: cancelOnAccountDeleted,
    retries: 2,
    concurrency: { key: "event.data.userId", limit: 1 },
    onFailure: async ({ event, error }) => {
      const { userId, resumeId } = resumeUploadedData.parse(event.data.event.data);
      // Only errors we raised on purpose carry a message that's safe to show the user.
      await failResumeParse(userId, resumeId, error.name === "NonRetriableError" ? error.message : undefined);
    },
  },
  async ({ event, step }) => {
    const { userId, resumeId } = event.data;
    await step.run("extract-text", async () => {
      try {
        await extractResumeText(userId, resumeId);
      } catch (err) {
        // A file with no readable text won't get better on retry.
        if (err instanceof UnreadableResume) throw new NonRetriableError(err.message, { cause: err });
        throw err;
      }
    });
    await step.run("build-profile", async () => {
      try {
        await buildProfileFromResume(userId, resumeId);
      } catch (err) {
        // "Not a resume" won't change on retry.
        if (err instanceof UnreadableResume) throw new NonRetriableError(err.message, { cause: err });
        throw err;
      }
    });
    await step.run("remove-older-files", () => removeOlderResumes(userId, resumeId));
  },
);
