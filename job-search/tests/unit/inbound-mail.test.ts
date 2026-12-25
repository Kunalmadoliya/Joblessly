import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseAlertEmail } from "@/server/modules/autopilot/job-alert-parsers";
import {
  bodyHtml,
  forwardedSenders,
  gmailConfirmation,
  gmailFilter,
  inboundAddress,
  inboundMail,
  messageKey,
  newToken,
  portalOf,
  secretMatches,
  tokenFor,
  type InboundMail,
} from "@/server/modules/inbound/inbound-mail";

const TOKEN = "abcdefgh234567qr";
const mail = (p: Record<string, unknown>): InboundMail => inboundMail.parse(p);
const foundit = readFileSync(join(__dirname, "../fixtures/job-alerts", "foundit-top-jobs.html"), "utf8");

describe("forwarding address", () => {
  it("makes 16-letter lowercase tokens", () => {
    const a = newToken();
    const b = newToken();
    expect(a).toMatch(/^[a-z2-7]{16}$/);
    expect(a).not.toBe(b);
  });

  it("builds the address for a domain or a Postmark inbound address", () => {
    expect(inboundAddress(TOKEN, "in.joblessly.app")).toBe(`${TOKEN}@in.joblessly.app`);
    expect(inboundAddress(TOKEN, "Abc123@inbound.postmarkapp.com")).toBe(`abc123+${TOKEN}@inbound.postmarkapp.com`);
  });

  it("finds the token in the envelope recipient when To is still the user's own inbox", () => {
    const m = mail({ ToFull: [{ Email: "kunal@gmail.com" }], OriginalRecipient: `${TOKEN}@in.joblessly.app` });
    expect(tokenFor(m, "in.joblessly.app")).toBe(TOKEN);
  });

  it("finds the token in Gmail's X-Forwarded-To header", () => {
    const m = mail({ ToFull: [{ Email: "kunal@gmail.com" }], Headers: [{ Name: "X-Forwarded-To", Value: `kunal@gmail.com, ${TOKEN.toUpperCase()}@IN.joblessly.app` }] });
    expect(tokenFor(m, "in.joblessly.app")).toBe(TOKEN);
  });

  it("reads the plus part on a Postmark inbound address", () => {
    const m = mail({ OriginalRecipient: `abc123+${TOKEN}@inbound.postmarkapp.com` });
    expect(tokenFor(m, "abc123@inbound.postmarkapp.com")).toBe(TOKEN);
    expect(tokenFor(mail({ OriginalRecipient: `other+${TOKEN}@inbound.postmarkapp.com` }), "abc123@inbound.postmarkapp.com")).toBeNull();
  });

  it("ignores other domains and malformed tokens", () => {
    expect(tokenFor(mail({ OriginalRecipient: `${TOKEN}@evil.com` }), "in.joblessly.app")).toBeNull();
    expect(tokenFor(mail({ OriginalRecipient: "admin@in.joblessly.app" }), "in.joblessly.app")).toBeNull();
    expect(tokenFor(mail({}), "in.joblessly.app")).toBeNull();
  });
});

describe("which portal sent it", () => {
  it("uses the sender of an auto-forwarded alert", () => {
    const m = mail({ FromFull: { Email: "jobalerts@foundit.in" }, HtmlBody: "<p>Top jobs</p>" });
    expect(portalOf(m, ["foundit", "naukri"])).toBe("foundit");
    expect(portalOf(m, ["naukri"])).toBeNull();
  });

  it("reads the From line of a hand-forwarded alert", () => {
    const text = "Check these\n\n---------- Forwarded message ---------\nFrom: Naukri <jobalert@naukri.com>\nDate: Mon, 21 Dec 2026\nSubject: Jobs for you\n";
    expect(forwardedSenders(text)).toEqual(["naukri.com"]);
    const m = mail({ FromFull: { Email: "kunal@gmail.com" }, TextBody: text });
    expect(portalOf(m, ["naukri"])).toBe("naukri");
  });

  it("reads the From line from HTML when there is no text part", () => {
    const html = `<div>---------- Forwarded message ---------<br>From: <strong>foundit</strong> &lt;<a href="mailto:jobs@mailer.foundit.in">jobs@mailer.foundit.in</a>&gt;<br>Date: today</div>`;
    expect(portalOf(mail({ From: "kunal@gmail.com", HtmlBody: html }), ["foundit"])).toBe("foundit");
  });

  it("does not trust lookalike domains", () => {
    expect(portalOf(mail({ FromFull: { Email: "jobs@foundit.in.evil.io" } }), ["foundit"])).toBeNull();
    expect(portalOf(mail({ From: "kunal@gmail.com", TextBody: "From: x <a@notnaukri.com>" }), ["naukri"])).toBeNull();
  });
});

describe("Gmail forwarding confirmation", () => {
  const confirm = (p: Record<string, unknown>) =>
    mail({
      FromFull: { Email: "forwarding-noreply@google.com" },
      Subject: "(#901234567) Gmail Forwarding Confirmation - Receive Mail from kunal@gmail.com",
      TextBody: "Confirmation code: 901234567\n\nTo allow, click https://mail-settings.google.com/mail/vf-%5BANGjdJ8%5D-abc and https://evil.example.com/x",
      ...p,
    });

  it("pulls out the code and only a Google link", () => {
    expect(gmailConfirmation(confirm({}))).toEqual({ code: "901234567", link: "https://mail-settings.google.com/mail/vf-%5BANGjdJ8%5D-abc" });
  });

  it("drops a non-Google link", () => {
    expect(gmailConfirmation(confirm({ TextBody: "Confirmation code: 901234567 https://mail-settings.google.com.evil.io/x" }))?.link).toBeNull();
  });

  it("ignores the same text from anyone else", () => {
    expect(gmailConfirmation(confirm({ FromFull: { Email: "forwarding-noreply@google.com.evil.io" } }))).toBeNull();
  });
});

describe("mail body", () => {
  it("turns a text-only alert into HTML with links", () => {
    const html = bodyHtml(mail({ TextBody: "Engineer <Acme>\nhttps://foundit.in/job/1" }));
    expect(html).toContain("Engineer &lt;Acme&gt;");
    expect(html).toContain(`<a href="https://foundit.in/job/1">`);
  });

  it("still parses a Foundit alert after Gmail forwards it", () => {
    const forwarded = `<div dir="ltr"><br><div class="gmail_quote">---------- Forwarded message ---------<br>From: foundit &lt;jobalerts@foundit.in&gt;<br><br>${foundit}</div></div>`;
    const direct = parseAlertEmail("foundit", foundit).jobs;
    const viaForward = parseAlertEmail("foundit", bodyHtml(mail({ HtmlBody: forwarded }))).jobs;
    expect(direct.length).toBeGreaterThan(0);
    expect(viaForward.map((j) => j.company)).toEqual(direct.map((j) => j.company));
  });

  it("keys a message by its Message-ID header first", () => {
    expect(messageKey(mail({ MessageID: "pm-1", Headers: [{ Name: "Message-ID", Value: "<ABC@foundit.in>" }] }))).toBe("<abc@foundit.in>");
    expect(messageKey(mail({ MessageID: "pm-1" }))).toBe("pm-1");
    expect(messageKey(mail({ Subject: "a" }))).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe("webhook secret", () => {
  const secret = "s3cret-s3cret-s3cret";
  const basic = (user: string, pass: string) => `Basic ${Buffer.from(`${user}:${pass}`).toString("base64")}`;

  it("accepts the secret as the Basic auth password or a key", () => {
    expect(secretMatches(basic("joblessly", secret), null, secret)).toBe(true);
    expect(secretMatches(null, secret, secret)).toBe(true);
  });

  it("refuses anything else", () => {
    expect(secretMatches(basic("joblessly", "nope"), null, secret)).toBe(false);
    expect(secretMatches(null, "nope", secret)).toBe(false);
    expect(secretMatches(null, null, secret)).toBe(false);
    expect(secretMatches(null, "", "")).toBe(false);
  });
});

describe("Gmail filter", () => {
  it("lists the picked portals' sender domains", () => {
    expect(gmailFilter(["foundit"])).toBe("from:(foundit.in OR monsterindia.com)");
    expect(gmailFilter([])).toContain("linkedin.com");
  });
});
