import { describe, expect, it } from "vitest";
import { isMissingPermission } from "@/server/modules/gmail/gmail-errors";

describe("isMissingPermission", () => {
  it("spots a Gmail box the person left unticked", () => {
    expect(isMissingPermission(403, "Gmail 403: Request had insufficient authentication scopes.")).toBe(true);
  });
  it("leaves limits and setup problems alone", () => {
    expect(isMissingPermission(403, "Gmail 403: userRateLimitExceeded")).toBe(false);
    expect(isMissingPermission(403, "Gmail 403: accessNotConfigured")).toBe(false);
    expect(isMissingPermission(401, "insufficient authentication scopes")).toBe(false);
  });
});
