import { describe, expect, it } from "vitest";
import { allowsRead, allowsSend, connectScopes, GMAIL_SCOPES, INBOX_ACCESS } from "@/lib/gmail-scopes";

const old = `openid,${GMAIL_SCOPES.send},${GMAIL_SCOPES.modify}`;

describe("Gmail permissions", () => {
  it("asks for reading only from the features that read, and only when inbox access is on", () => {
    expect(connectScopes(false)).toEqual([GMAIL_SCOPES.send]);
    expect(connectScopes(true)).toContain(GMAIL_SCOPES.send);
    expect(connectScopes(true).includes(GMAIL_SCOPES.modify)).toBe(INBOX_ACCESS);
  });

  it("does not read a mailbox on an older, wider grant while inbox access is off", () => {
    expect(allowsRead(old)).toBe(INBOX_ACCESS);
    expect(allowsSend(old)).toBe(true);
  });

  it("needs a Gmail scope to send", () => {
    expect(allowsSend(GMAIL_SCOPES.send)).toBe(true);
    expect(allowsSend("openid email profile")).toBe(false);
    expect(allowsSend(null)).toBe(false);
    expect(allowsRead(GMAIL_SCOPES.send)).toBe(false);
  });
});
