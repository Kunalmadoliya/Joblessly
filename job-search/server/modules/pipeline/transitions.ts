// Pure board rules: what status a company moves to, and what that changes.
// No database here, so every rule is unit tested.

export const PIPELINE_STATUSES = ["to_call", "called", "awaiting", "selected", "rejected"] as const;
export type PipelineStatus = (typeof PIPELINE_STATUSES)[number];

export const STATUS_LABEL: Record<PipelineStatus, string> = {
  to_call: "To call",
  called: "Called",
  awaiting: "Awaiting response",
  selected: "Selected",
  rejected: "Rejected",
};

const DAY_MS = 86_400_000;

/** A decision was made: nothing left to chase, so pending call-backs are cancelled. */
export const isClosed = (status: PipelineStatus) => status === "selected" || status === "rejected";

/** Waiting on the company: remind the user to follow up after their chosen number of days. */
export function followUpAt(status: PipelineStatus, followUpDays: number, now: Date): Date | null {
  return status === "awaiting" ? new Date(now.getTime() + followUpDays * DAY_MS) : null;
}

/** Logging a call moves a company out of "To call"; later calls don't change the status. */
export const statusAfterCall = (current: PipelineStatus): PipelineStatus | null => (current === "to_call" ? "called" : null);

export const describeMove = (from: PipelineStatus, to: PipelineStatus, reason: string) => `${STATUS_LABEL[from]} → ${STATUS_LABEL[to]}: ${reason}`;

export type ReplyOutcome = "selected" | "interview" | "assessment" | "rejected" | "auto_ack" | "info_request" | "other";

/** Where a company reply moves the company. "other" replies don't move it. */
export function statusForReply(outcome: ReplyOutcome): PipelineStatus | null {
  switch (outcome) {
    case "selected":
      return "selected";
    case "rejected":
      return "rejected";
    case "interview":
    case "assessment":
    case "info_request":
    case "auto_ack":
      return "awaiting";
    case "other":
      return null;
  }
}

/**
 * Should an automatically sorted reply move the company? Never out of "Selected":
 * an automatic acknowledgement after an offer must not undo it.
 * (When the user labels a reply themselves, their choice always applies.)
 */
export const autoMoveAllowed = (current: PipelineStatus, target: PipelineStatus) => current !== "selected" && current !== target;
