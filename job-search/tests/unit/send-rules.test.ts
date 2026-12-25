import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkContent,
  inQuietHours,
  isGmailThrottle,
  nextSendWindow,
  OPT_OUT_FOOTER,
  randomGapSeconds,
  shouldPauseForBounces,
  withOptOutFooter,
} from "@/server/modules/emails/send-rules";

const utc = (s: string) => new Date(`${s}Z`);

describe("quiet hours (10 pm to 7 am IST)", () => {
  it.each([
    ["2026-12-20T16:29:00", false],
    ["2026-12-20T16:30:00", true],
    ["2026-12-20T20:00:00", true],
    ["2026-12-21T01:29:00", true],
    ["2026-12-21T01:30:00", false],
  ])("%s UTC in quiet hours: %s", (t, quiet) => {
    expect(inQuietHours(utc(t))).toBe(quiet);
  });

  it("defers a quiet-hours send to the next 7 am IST, and leaves other times alone", () => {
    expect(nextSendWindow(utc("2026-12-20T17:00:00")).toISOString()).toBe("2026-12-21T01:30:00.000Z");
    expect(nextSendWindow(utc("2026-12-20T20:00:00")).toISOString()).toBe("2026-12-21T01:30:00.000Z");
    const day = utc("2026-12-20T06:00:00");
    expect(nextSendWindow(day)).toBe(day);
  });
});

describe("pacing", () => {
  it("keeps the gap between 60 and 240 seconds", () => {
    expect(randomGapSeconds(0)).toBe(60);
    expect(randomGapSeconds(0.5)).toBe(150);
    expect(randomGapSeconds(0.9999999)).toBeLessThanOrEqual(240);
    expect(randomGapSeconds(5)).toBeLessThanOrEqual(240);
  });
});

describe("content rules", () => {
  it("allows plain text with one link", () => {
    expect(checkContent("Hello,\nPortfolio: https://me.dev\nThanks,\nA\n+91 90000 00000\na@b.com")).toEqual([]);
  });
  it("rejects two links, shorteners and HTML", () => {
    expect(checkContent("https://me.dev and https://github.com/me")[0]).toMatch(/one link/);
    expect(checkContent("See https://bit.ly/abc").join()).toMatch(/shorteners/);
    expect(checkContent('Hi <img src="https://t.example/p.gif">').join()).toMatch(/plain text/);
  });
});

describe("opt-out footer", () => {
  it("is added once by code", () => {
    const once = withOptOutFooter("Hello");
    expect(once.endsWith(OPT_OUT_FOOTER)).toBe(true);
    expect(withOptOutFooter(once)).toBe(once);
  });
});

describe("auto-pause", () => {
  it("pauses on 2 bounces in the last 10 sends", () => {
    const sends = (bounces: number[]) => Array.from({ length: 12 }, (_, i) => ({ bounced: bounces.includes(i) }));
    expect(shouldPauseForBounces(sends([0]))).toBe(false);
    expect(shouldPauseForBounces(sends([0, 9]))).toBe(true);
    expect(shouldPauseForBounces(sends([0, 11]))).toBe(false);
  });
  it("treats Gmail rate limits and suspensions as a reason to pause", () => {
    expect(isGmailThrottle(429, "")).toBe(true);
    expect(isGmailThrottle(403, "Gmail 403: User-rate limit exceeded: userRateLimitExceeded")).toBe(true);
    expect(isGmailThrottle(403, "Daily user sending limit exceeded")).toBe(true);
    expect(isGmailThrottle(400, "Invalid To header")).toBe(false);
  });
});

describe("every send path", () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
    });

  it("calls a send guard wherever Gmail sending is called", () => {
    const callers = files("server").filter((f) => !f.endsWith("gmail.service.ts") && /\bsendGmail\(/.test(readFileSync(f, "utf8")));
    expect(callers.length).toBeGreaterThan(0);
    for (const f of callers) expect(readFileSync(f, "utf8"), f).toMatch(/\bguard(?:Personal)?Send\(/);
  });

  it("guards every inbox send with the personal guard", () => {
    const src = readFileSync(join("server", "modules", "inbox", "mailbox.service.ts"), "utf8");
    expect(src.match(/\bsendGmail\(/g)?.length).toBe(src.match(/\bguardPersonalSend\(/g)?.length);
  });

  it("calls guardSend before queueing a send", () => {
    const queuers = files("server").filter((f) => /emailSendApproved\.create\(/.test(readFileSync(f, "utf8")));
    for (const f of queuers) expect(readFileSync(f, "utf8"), f).toMatch(/\bguardSend\(/);
  });
});
