import { describe, expect, it } from "vitest";
import { readSheet, SheetError } from "@/server/modules/import/sheet";

const csv = (text: string) => new TextEncoder().encode(text);

describe("readSheet", () => {
  it("reads rows, finds the domain from the website or a work email, and normalises phones", async () => {
    const { rows, skipped } = await readSheet(
      csv(
        [
          "Company,Website,Phone,Email,Notes",
          "Acme,https://www.acme.in/careers,98765 43210,,met at fair",
          "Beta,,not a phone,hr@Beta.co.in,",
          "Gamma,,,someone@gmail.com,",
        ].join("\n"),
      ),
      "list.csv",
      10,
    );
    expect(skipped).toEqual([]);
    expect(rows).toEqual([
      { row: 2, company: "Acme", domain: "acme.in", email: null, phone: "+919876543210", notes: "met at fair", crawl: true },
      { row: 3, company: "Beta", domain: "beta.co.in", email: "hr@beta.co.in", phone: null, notes: null, crawl: true },
      { row: 4, company: "Gamma", domain: null, email: "someone@gmail.com", phone: null, notes: null, crawl: true },
    ]);
  });

  it("asks for only one crawl per company when the file repeats it", async () => {
    const { rows } = await readSheet(csv("Company,Domain\nAcme,acme.in\nAcme India,www.acme.in\nZeta,\nzeta,"), "list.csv", 10);
    expect(rows.map((r) => r.crawl)).toEqual([true, false, true, false]);
  });

  it("skips blank and invalid rows, and reports rows past the plan's limit", async () => {
    const { rows, skipped } = await readSheet(csv("Company,Email\nA,\n,\nB,not-an-email\nC,\nD,\nE,"), "list.csv", 4);
    expect(rows.map((r) => r.company)).toEqual(["A", "C"]);
    expect(skipped.map((s) => s.row)).toEqual([4, 6]);
    expect(skipped[1].reason).toMatch(/imports 4 rows at a time/);
  });

  it("rejects a file without a Company column", async () => {
    await expect(readSheet(csv("Name of firm,Phone\nAcme,1"), "list.csv", 10)).rejects.toThrow(SheetError);
  });
});
