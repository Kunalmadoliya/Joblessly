import { NonRetriableError } from "inngest";
import {
  buildProfileFromResume,
  failResumeParse,
  removeOlderResumes,
  runResumeGate,
  UnreadableResume,
} from "@/server/modules/resume/resume.service";
import { inngest } from "../client";
import { cancelOnAccountDeleted, resumeUploaded, resumeUploadedData } from "../events";

// Gate first, extraction only if the gate passes. A rejected or unsure file stops after
// the gate: nothing is extracted and no resume scan is used.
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
    const gate = await step.run("gate", async () => {
      try {
        return await runResumeGate(userId, resumeId);
      } catch (err) {
        if (err instanceof UnreadableResume) throw new NonRetriableError(err.message, { cause: err });
        throw err;
      }
    });
    if (gate !== "extract") return { gate };

    await step.run("build-profile", async () => {
      try {
        await buildProfileFromResume(userId, resumeId);
      } catch (err) {
        if (err instanceof UnreadableResume) throw new NonRetriableError(err.message, { cause: err });
        throw err;
      }
    });
    await step.run("remove-older-files", () => removeOlderResumes(userId, resumeId));
    return { gate };
  },
);
