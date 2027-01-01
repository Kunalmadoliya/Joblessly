import { describe, expect, it } from "vitest";
import { isKnownSite, readSite, sameSite, siteName } from "@/lib/job-sites";

describe("job sites", () => {
  it("reads a link, a domain, a sender's address or a name", () => {
    for (const text of ["https://www.jobaaj.com/jobs?q=1", "Jobaaj.com", "alerts@mail.jobaaj.com", "Jobaaj"]) expect(readSite(text)).toEqual({ domain: "jobaaj.com" });
    expect(readSite("jobs.example.co.in")).toEqual({ domain: "example.co.in" });
    expect(readSite("news.co.in")).toEqual({ domain: "news.co.in" });
  });

  it("refuses what isn't a job site", () => {
    for (const text of ["", "jobs", "co.in", "gmail.com", "someone@yahoo.co.in", "a b.com", "<x>.com", "%.com"]) expect(readSite(text)).toHaveProperty("problem");
  });

  it("matches whole names only", () => {
    expect(sameSite("match.indeed.com", "indeed.com")).toBe(true);
    expect(sameSite("notindeed.com", "indeed.com")).toBe(false);
    expect(isKnownSite("unstop.news")).toBe(true);
    expect(isKnownSite("fakeunstop.news")).toBe(false);
  });

  it("names a site for people", () => {
    expect([siteName("jobslooker.com"), siteName("match.indeed.com"), siteName("news.hirefast.example")]).toEqual(["JobsLooker", "Indeed", "Hirefast"]);
  });
});
