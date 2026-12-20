import { describe, expect, it } from "vitest";
import { REPLY_LABELS } from "@/server/integrations/openai";
import {
  actionsForLabel,
  composeFollowUp,
  followUpDueAt,
  followUpLineOk,
  followUpSkipReason,
  followUpSubject,
  isBounceMessage,
  parseReplyDate,
  reminderMinutes,
  templateFollowUp,
} from "@/server/modules/replies/reply-rules";

describe("bounce detection", () => {
  it("spots delivery failures", () => {
    expect(isBounceMessage({ fromAddress: "mailer-daemon@googlemail.com", subject: "Delivery Status Notification (Failure)" })).toBe(true);
    expect(isBounceMessage({ fromAddress: "postmaster@acme.com", subject: "anything" })).toBe(true);
    expect(isBounceMessage({ fromAddress: "noreply@acme.com", subject: "Undeliverable: Application" })).toBe(true);
    expect(isBounceMessage({ fromAddress: "x@acme.com", subject: "Mail delivery failed: returning message to sender" })).toBe(true);
  });
  it("leaves people alone", () => {
    expect(isBounceMessage({ fromAddress: "priya@acme.com", subject: "Re: Application: Backend Intern" })).toBe(false);
  });
});

describe("label to status mapping", () => {
  it("keeps positive replies in progress and stops the follow-up", () => {
    for (const l of ["interested", "asks_for_details", "asks_for_call", "interview_scheduled"] as const) {
      expect(actionsForLabel(l)).toEqual({ status: "awaiting", suppress: null, cancelFollowUp: true, notify: true });
    }
  });
  it("rejects and suppresses on not hiring and rejected", () => {
    expect(actionsForLabel("not_hiring")).toMatchObject({ status: "rejected", suppress: "not_hiring", cancelFollowUp: true });
    expect(actionsForLabel("rejected")).toMatchObject({ status: "rejected", suppress: "rejected", cancelFollowUp: true });
  });
  it("suppresses on unsubscribe without moving the company", () => {
    expect(actionsForLabel("unsubscribe")).toMatchObject({ status: null, suppress: "unsubscribe", cancelFollowUp: true });
  });
  it("ignores auto replies and keeps the follow-up timer", () => {
    expect(actionsForLabel("auto_reply")).toEqual({ status: null, suppress: null, cancelFollowUp: false, notify: false });
  });
  it("covers every label", () => {
    for (const l of REPLY_LABELS) expect(actionsForLabel(l)).toBeDefined();
  });
});

describe("reply dates", () => {
  const now = new Date("2026-03-02T05:00:00Z");
  it("takes a real future time", () => {
    expect(parseReplyDate("2026-03-04T11:00:00+05:30", now)?.toISOString()).toBe("2026-03-04T05:30:00.000Z");
  });
  it("never guesses", () => {
    expect(parseReplyDate("next Tuesday", now)).toBeNull();
    expect(parseReplyDate(null, now)).toBeNull();
    expect(parseReplyDate("2026-03-01T11:00:00+05:30", now)).toBeNull();
    expect(parseReplyDate("2027-03-01T11:00:00+05:30", now)).toBeNull();
  });
  it("reminds an hour before", () => {
    expect(reminderMinutes(new Date(now.getTime() + 3 * 3600_000), now)).toBe(120);
    expect(reminderMinutes(new Date(now.getTime() + 10 * 60_000), now)).toBe(1);
  });
});

describe("follow-up skip conditions", () => {
  const ok = { allowed: true, replied: false, bounced: false, suppressed: false, entryStatus: "awaiting" as const };
  it("sends when nothing happened", () => expect(followUpSkipReason(ok)).toBeNull());
  it("skips on a reply, bounce, opt-out, decision or when off", () => {
    expect(followUpSkipReason({ ...ok, replied: true })).toMatch(/replied/);
    expect(followUpSkipReason({ ...ok, bounced: true })).toMatch(/bounced/);
    expect(followUpSkipReason({ ...ok, suppressed: true })).toMatch(/not to be emailed/);
    expect(followUpSkipReason({ ...ok, entryStatus: "rejected" })).toMatch(/decided/);
    expect(followUpSkipReason({ ...ok, entryStatus: "selected" })).toMatch(/decided/);
    expect(followUpSkipReason({ ...ok, allowed: false })).toMatch(/off/);
  });
  it("is due 3 days after the first email", () => {
    expect(followUpDueAt(new Date("2026-03-02T05:00:00Z")).toISOString()).toBe("2026-03-05T05:00:00.000Z");
  });
});

describe("follow-up text", () => {
  it("replies with Re: once", () => {
    expect(followUpSubject("Application: Backend Intern | Aarav Mehta")).toBe("Re: Application: Backend Intern | Aarav Mehta");
    expect(followUpSubject("Re: Hello")).toBe("Re: Hello");
  });
  it("has a template that passes its own checks", () => {
    const t = templateFollowUp("Application: Backend Intern | Aarav Mehta");
    expect(t).toContain("Backend Intern");
    expect(followUpLineOk(t)).toBe(true);
  });
  it("rejects pushy or linked lines", () => {
    expect(followUpLineOk("Just checking in again on my application for the role. ".repeat(4))).toBe(false);
    expect(followUpLineOk(`See https://me.dev for more. ${"word ".repeat(30)}`)).toBe(false);
    expect(followUpLineOk("Too short.")).toBe(false);
  });
  it("signs with the exact name and phone", () => {
    const body = composeFollowUp("Line.", { name: "Aarav Mehta", phone: "+91-9000000000" }, null);
    expect(body).toBe("Hello Sir/Ma'am,\n\nLine.\n\nThank you,\nAarav Mehta\n+91-9000000000");
    expect(composeFollowUp("Line.", { name: "A", phone: null }, "Priya")).toBe("Hello Priya,\n\nLine.\n\nThank you,\nA");
  });
});
