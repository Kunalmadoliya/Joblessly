import { describe, expect, it } from "vitest";
import { buildRawMessage } from "@/server/integrations/gmail-api";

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
