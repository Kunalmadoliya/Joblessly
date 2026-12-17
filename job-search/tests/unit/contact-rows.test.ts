import { describe, expect, it } from "vitest";
import type { ContactRow } from "@/server/modules/companies/companies.repository";
import { mergeDuplicateContacts } from "@/server/modules/companies/contact-rows";

const row = (over: Partial<ContactRow>): ContactRow => ({
  kind: "email",
  value: "jobs@acme.in",
  label: "Hiring",
  source: "crawled",
  sourceUrl: null,
  confidence: 50,
  verified: false,
  ...over,
});

describe("mergeDuplicateContacts", () => {
  it("merges a crawled address with the same guessed role address (python.org regression)", () => {
    const out = mergeDuplicateContacts([
      row({ source: "crawled", sourceUrl: "https://acme.in/jobs", confidence: 95, verified: false }),
      row({ source: "pattern", sourceUrl: null, confidence: 37, verified: true }),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ source: "crawled", confidence: 95, verified: true, sourceUrl: "https://acme.in/jobs" });
  });

  it("keeps a source URL from the weaker copy when the stronger has none", () => {
    const out = mergeDuplicateContacts([row({ confidence: 20, sourceUrl: "https://acme.in/a" }), row({ confidence: 60, sourceUrl: null })]);
    expect(out[0]).toMatchObject({ confidence: 60, sourceUrl: "https://acme.in/a" });
  });

  it("treats the same value of a different kind as different", () => {
    expect(mergeDuplicateContacts([row({ kind: "email", value: "x" }), row({ kind: "phone", value: "x" })])).toHaveLength(2);
  });

  it("keeps order and leaves unique rows alone", () => {
    const rows = [row({ value: "a@acme.in" }), row({ value: "b@acme.in" })];
    expect(mergeDuplicateContacts(rows)).toEqual(rows);
  });
});
