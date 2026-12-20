import { describe, expect, it } from "vitest";
import { buildMime, buildRawMessage } from "@/server/integrations/gmail-api";

const decode = (raw: string) => Buffer.from(raw, "base64url").toString("utf8");
const msg = { to: "hr@acme.in", subject: "Internship", body: "Hello", fromName: "Priya" };

describe("buildRawMessage", () => {
  it("builds a plain-text message with base64 body", () => {
    const mime = decode(buildRawMessage(msg));
    expect(mime).toContain("To: hr@acme.in\r\n");
    expect(mime).toContain("Subject: Internship\r\n");
    expect(mime).toContain(`\r\n\r\n${Buffer.from("Hello").toString("base64")}`);
  });

  it("strips newlines from headers, so a subject can't inject a Bcc", () => {
    const mime = decode(buildRawMessage({ ...msg, subject: "Hi\r\nBcc: victim@evil.com" }));
    expect(mime).not.toMatch(/^Bcc:/m);
    expect(mime).toContain("Subject: Hi Bcc: victim@evil.com\r\n");
  });

  it("encodes non-ASCII names and subjects", () => {
    const mime = decode(buildRawMessage({ ...msg, fromName: "प्रिया", subject: "नमस्ते" }));
    expect(mime).toContain(`From: =?UTF-8?B?${Buffer.from("प्रिया").toString("base64")}?= <me>`);
  });

  it.each(["not-an-email", "a@b@c.in", "<x@y.in>", "x y@acme.in"])("rejects the recipient %j", (to) => {
    expect(() => buildRawMessage({ ...msg, to })).toThrow("Invalid recipient address.");
  });
});

describe("buildMime with an attachment", () => {
  const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]); // "%PDF-1.7"
  const attachment = { fileName: "Priya Resume.pdf", mime: "application/pdf", bytes: pdf };

  it("sends the text and the file as two parts of one multipart message", () => {
    const mime = buildMime({ ...msg, attachment });
    const boundary = mime.match(/boundary="([^"]+)"/)![1];
    const parts = mime.split(`--${boundary}`);
    expect(parts).toHaveLength(4); // headers, text, file, closing "--"
    expect(parts[1]).toContain('Content-Type: text/plain; charset="UTF-8"');
    expect(parts[1]).toContain(Buffer.from("Hello").toString("base64"));
    expect(parts[2]).toContain('Content-Type: application/pdf; name="Priya Resume.pdf"');
    expect(parts[2]).toContain('Content-Disposition: attachment; filename="Priya Resume.pdf"');
    expect(parts[2]).toContain(Buffer.from(pdf).toString("base64"));
    expect(parts[3].startsWith("--")).toBe(true);
  });

  it("keeps file names from breaking out of the header", () => {
    const mime = buildMime({ ...msg, attachment: { ...attachment, fileName: 'a"b\r\nBcc: x@evil.com.pdf' } });
    expect(mime).not.toMatch(/^Bcc:/m);
    expect(mime).toContain('filename="ab Bcc: x@evil.com.pdf"');
  });

  it("gives non-ASCII names an ASCII fallback and the exact name", () => {
    const mime = buildMime({ ...msg, attachment: { ...attachment, fileName: "रिज़्यूमे.pdf" } });
    expect(mime).toMatch(/filename="_+\.pdf"/);
    expect(mime).toContain(`filename*=UTF-8''${encodeURIComponent("रिज़्यूमे.pdf")}`);
  });

  it("falls back to a generic type for an odd mime value", () => {
    const mime = buildMime({ ...msg, attachment: { ...attachment, mime: "application/pdf\r\nX: y" } });
    expect(mime).toContain("Content-Type: application/octet-stream;");
  });

  it("wraps base64 lines at 76 characters", () => {
    const big = new Uint8Array(400).fill(65);
    const lines = buildMime({ ...msg, attachment: { ...attachment, bytes: big } }).split("\r\n");
    expect(Math.max(...lines.map((l) => l.length))).toBeLessThanOrEqual(120);
    expect(lines.filter((l) => /^[A-Za-z0-9+/=]{76}$/.test(l)).length).toBeGreaterThan(3);
  });
});

describe("thread replies", () => {
  it("adds In-Reply-To and References for a follow-up", () => {
    const mime = buildMime({ ...msg, inReplyTo: "<abc123@mail.gmail.com>" });
    expect(mime).toContain("In-Reply-To: <abc123@mail.gmail.com>\r\n");
    expect(mime).toContain("References: <abc123@mail.gmail.com>\r\n");
  });
  it("ignores a malformed or injected Message-ID", () => {
    expect(buildMime({ ...msg, inReplyTo: "<a@b>\r\nBcc: x@evil.com" })).not.toContain("In-Reply-To");
    expect(buildMime({ ...msg, inReplyTo: "no-brackets@b" })).not.toContain("In-Reply-To");
  });
});
