import { afterEach, describe, expect, it, vi } from "vitest";
import { getMessageFull } from "@/server/integrations/gmail-api";

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64url");

afterEach(() => vi.unstubAllGlobals());

describe("opening one email", () => {
  it("turns an HTML-only email into readable text and keeps the reply details", async () => {
    const message = {
      id: "18c2f0a1b2c3d4e5",
      threadId: "18c2f0a1b2c3d4e0",
      labelIds: ["INBOX", "UNREAD"],
      internalDate: "1766650000000",
      payload: {
        mimeType: "multipart/alternative",
        headers: [
          { name: "From", value: "Priya <priya@acme.in>" },
          { name: "Reply-To", value: "hr@acme.in" },
          { name: "To", value: "me@gmail.com" },
          { name: "Subject", value: "Interview on Monday" },
          { name: "Message-ID", value: "<abc123@acme.in>" },
        ],
        parts: [
          {
            mimeType: "text/html",
            body: { data: b64(`<html><head><style>p{color:red}</style></head><body><p>Hi Kunal,</p><p>Can you join at <b>11am</b>?<br>Thanks</p><a href="https://meet.google.com/xyz">Join</a></body></html>`) },
          },
        ],
      },
    };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(message), { status: 200 })));
    const m = await getMessageFull("token", message.id);
    expect(m.subject).toBe("Interview on Monday");
    expect(m.replyTo).toBe("hr@acme.in");
    expect(m.messageIdHeader).toBe("<abc123@acme.in>");
    expect(m.unread).toBe(true);
    expect(m.text).toContain("Hi Kunal,");
    expect(m.text).toContain("Can you join at 11am?\nThanks");
    expect(m.text).toContain("Join (https://meet.google.com/xyz)");
    expect(m.text).not.toContain("color:red");
  });
});
