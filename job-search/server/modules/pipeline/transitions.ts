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

export const isClosed = (status: PipelineStatus) => status === "selected" || status === "rejected";

export function followUpAt(status: PipelineStatus, followUpDays: number, now: Date): Date | null {
  return status === "awaiting" ? new Date(now.getTime() + followUpDays * DAY_MS) : null;
}

export const statusAfterCall = (current: PipelineStatus): PipelineStatus | null => (current === "to_call" ? "called" : null);

export const describeMove = (from: PipelineStatus, to: PipelineStatus, reason: string) => `${STATUS_LABEL[from]} → ${STATUS_LABEL[to]}: ${reason}`;

export type ReplyOutcome = "selected" | "interview" | "assessment" | "rejected" | "auto_ack" | "info_request" | "other";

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

export const autoMoveAllowed = (current: PipelineStatus, target: PipelineStatus) => current !== "selected" && current !== target;
