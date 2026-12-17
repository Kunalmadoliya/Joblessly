import { describe, expect, it } from "vitest";
import {
  autoMoveAllowed,
  describeMove,
  followUpAt,
  isClosed,
  PIPELINE_STATUSES,
  statusAfterCall,
  statusForReply,
  type ReplyOutcome,
} from "@/server/modules/pipeline/transitions";

const now = new Date("2026-12-17T10:00:00Z");

describe("board transitions", () => {
  it("treats only selected and rejected as closed", () => {
    expect(PIPELINE_STATUSES.filter(isClosed)).toEqual(["selected", "rejected"]);
  });

  it("sets a follow-up date only while awaiting a response", () => {
    expect(followUpAt("awaiting", 5, now)).toEqual(new Date("2026-12-22T10:00:00Z"));
    for (const s of PIPELINE_STATUSES.filter((s) => s !== "awaiting")) expect(followUpAt(s, 5, now)).toBeNull();
  });

  it("moves a company to Called on its first logged call only", () => {
    expect(statusAfterCall("to_call")).toBe("called");
    for (const s of ["called", "awaiting", "selected", "rejected"] as const) expect(statusAfterCall(s)).toBeNull();
  });

  it("describes a move for the activity history", () => {
    expect(describeMove("to_call", "called", "call logged")).toBe("To call → Called: call logged");
  });
});

describe("company replies", () => {
  it.each<[ReplyOutcome, string | null]>([
    ["selected", "selected"],
    ["rejected", "rejected"],
    ["interview", "awaiting"],
    ["assessment", "awaiting"],
    ["info_request", "awaiting"],
    ["auto_ack", "awaiting"],
    ["other", null],
  ])("%s moves the company to %s", (outcome, status) => {
    expect(statusForReply(outcome)).toBe(status);
  });

  it("never lets an automatic reply move a company out of Selected", () => {
    expect(autoMoveAllowed("selected", "awaiting")).toBe(false);
    expect(autoMoveAllowed("selected", "rejected")).toBe(false);
  });

  it("allows other automatic moves, but not a move to the same status", () => {
    expect(autoMoveAllowed("awaiting", "rejected")).toBe(true);
    expect(autoMoveAllowed("called", "selected")).toBe(true);
    expect(autoMoveAllowed("awaiting", "awaiting")).toBe(false);
  });
});
