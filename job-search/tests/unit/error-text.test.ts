import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/client/api";
import { errorText } from "@/lib/client/error-text";

describe("error pop-ups", () => {
  it("says what to do when there is a way to fix it", () => {
    expect(errorText(new ApiError("AI writes your emails from your resume.", 412, "resume_needed"))).toEqual({
      title: "Upload your resume first",
      detail: "AI writes your emails from your resume.",
      action: { label: "Upload resume", href: "/app/settings" },
    });
    expect(errorText(new ApiError("You've used all 3.", 402, "quota_exceeded")).action?.href).toBe("/app/billing");
  });

  it("keeps the server's own words for errors it doesn't know", () => {
    expect(errorText(new ApiError("That domain is taken.", 409, "something_new"))).toEqual({ title: "That didn't work", detail: "That domain is taken." });
    expect(errorText(new ApiError("Wait a minute.", 429)).title).toBe("Let's slow down a little");
  });

  it("explains a lost connection, and never shows an empty message", () => {
    expect(errorText(new TypeError("Failed to fetch")).title).toBe("You seem to be offline");
    expect(errorText(undefined).detail).not.toBe("");
  });
});
