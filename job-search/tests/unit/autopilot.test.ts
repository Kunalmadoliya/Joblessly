import {readFileSync} from "node:fs";
import {join} from "node:path";
import {describe, expect, it} from "vitest";
import {
  alertText,
  parseAlertEmail,
  parseExperience,
  parseJobAlert,
  parseSalary,
  portalForSender,
} from "@/server/modules/autopilot/job-alert-parsers";
import {
  afterUserQuietHours,
  dedupeHash,
  experienceOf,
  inUserQuietHours,
  jobPostingText,
  scoreJob,
  type MatchPrefs,
} from "@/server/modules/autopilot/job-match";

const fixture = (name: string) =>
  readFileSync(
    join(__dirname, "../fixtures/job-alerts", `${name}.html`),
    "utf8",
  );

describe("portal senders", () => {
  it("accepts only the picked portals' own domains", () => {
    expect(portalForSender("linkedin.com", ["linkedin"])).toBe("linkedin");
    expect(portalForSender("e.naukri.com", ["naukri"])).toBe("naukri");
    expect(portalForSender("linkedin.com", ["naukri"])).toBeNull();
    expect(portalForSender("linkedin.com.evil.io", ["linkedin"])).toBeNull();
    expect(portalForSender("notlinkedin.com", ["linkedin"])).toBeNull();
  });
});

describe("portal parsers", () => {
  it("LinkedIn", () => {
    const jobs = parseJobAlert("linkedin", fixture("linkedin"));
    expect(jobs).toHaveLength(2);
    expect(jobs[0]).toMatchObject({
      role: "Backend Developer",
      company: "Northwind Logistics",
      salaryMin: 600000,
      salaryMax: 900000,
      salaryPeriod: "year",
    });
    expect(jobs[0].location).toMatch(/Pune/);
    expect(jobs[0].jobUrl).not.toMatch(/trackingId|refId|midToken/);
    expect(jobs[1]).toMatchObject({
      role: "Senior Data Engineer",
      company: "Contoso Analytics",
      experienceMin: 5,
      experienceMax: 8,
    });
  });
  it("Naukri", () => {
    const jobs = parseJobAlert("naukri", fixture("naukri"));
    expect(jobs).toHaveLength(2);
    expect(jobs[0]).toMatchObject({
      role: "Python Developer",
      company: "Fabrikam Pvt Ltd",
      experienceMin: 1,
      experienceMax: 3,
      salaryMin: 400000,
      salaryMax: 700000,
    });
    expect(jobs[0].location).toMatch(/Noida/);
    expect(jobs[1]).toMatchObject({
      role: "React Developer",
      company: "Tailspin Toys",
      location: "Mumbai",
      experienceMin: 0,
    });
  });
  it("Indeed", () => {
    const jobs = parseJobAlert("indeed", fixture("indeed"));
    expect(jobs).toHaveLength(2);
    expect(jobs[0]).toMatchObject({
      role: "Full Stack Developer",
      company: "Woodgrove Software",
      salaryMin: 50000,
      salaryMax: 70000,
      salaryPeriod: "month",
    });
    expect(jobs[1]).toMatchObject({
      role: "Junior QA Engineer",
      company: "Litware Inc",
      location: "Remote",
    });
  });
  it("Foundit", () => {
    const jobs = parseJobAlert("foundit", fixture("foundit"));
    expect(jobs.map((j) => [j.role, j.company, j.location])).toEqual([
      ["Frontend Engineer", "Adventure Works", "Chennai"],
      ["DevOps Engineer", "Proseware", "Gurgaon"],
    ]);
  });
  it("Internshala", () => {
    const jobs = parseJobAlert("internshala", fixture("internshala"));
    expect(jobs).toHaveLength(2);
    expect(jobs[0]).toMatchObject({
      role: "Web Development",
      company: "Fourth Coffee",
      location: "Jaipur",
      salaryMin: 10000,
      salaryPeriod: "month",
    });
    expect(jobs[1]).toMatchObject({
      company: "Wingtip Labs",
      location: "Work From Home",
    });
  });
  it("finds nothing in mail that isn't an alert", () => {
    expect(
      parseJobAlert(
        "linkedin",
        "<p>Your weekly network update</p><a href='https://www.linkedin.com/feed'>Feed</a>",
      ),
    ).toEqual([]);
  });
  it("gives the AI fallback text with links", () => {
    const t = alertText(fixture("foundit"));
    expect(t).toContain("Frontend Engineer");
    expect(t).toContain("https://www.foundit.in/job/");
  });
});

describe("salary and experience", () => {
  it("reads common formats", () => {
    expect(parseSalary("₹ 6-9 LPA")).toEqual({
      salaryMin: 600000,
      salaryMax: 900000,
      salaryPeriod: "year",
    });
    expect(parseSalary("12 Lacs PA")).toEqual({
      salaryMin: 1200000,
      salaryMax: 1200000,
      salaryPeriod: "year",
    });
    expect(parseSalary("Not disclosed").salaryMin).toBeNull();
    expect(parseExperience("3+ years")).toEqual({
      experienceMin: 3,
      experienceMax: null,
    });
    expect(parseExperience("Freshers welcome")).toEqual({
      experienceMin: 0,
      experienceMax: 0,
    });
  });
});

describe("dedupe", () => {
  it("treats the same job from two alerts as one", () => {
    const a = dedupeHash("u1", {
      company: "Fabrikam Pvt Ltd",
      role: "Python Developer",
      location: "Noida",
    });
    const b = dedupeHash("u1", {
      company: "fabrikam",
      role: "python developer",
      location: "Noida ",
    });
    expect(a).toBe(b);
    expect(
      dedupeHash("u2", {
        company: "fabrikam",
        role: "python developer",
        location: "Noida",
      }),
    ).not.toBe(a);
    expect(
      dedupeHash("u1", {
        company: "fabrikam",
        role: "python developer",
        location: "Pune",
      }),
    ).not.toBe(a);
  });
});

describe("match score", () => {
  const job = {
    role: "Backend Developer",
    company: "Northwind",
    location: "Pune",
    salaryMin: 600000,
    salaryMax: 900000,
    salaryPeriod: "year" as const,
    experienceMin: 0,
    experienceMax: 2,
    jobUrl: null,
  };
  const prefs: MatchPrefs = {
    roles: "Backend Developer, Python Developer",
    skills: "Python, SQL",
    locations: "Pune",
    experienceYears: 1,
    salaryFloor: 500000,
    minScore: 50,
  };
  it("scores a good match high", () => {
    expect(scoreJob(job, prefs)).toEqual({score: 100, skipReason: null});
  });
  it("skips jobs asking for far more experience", () => {
    const r = scoreJob({...job, experienceMin: 5}, prefs);
    expect(r.skipReason).toMatch(/5\+ years/);
  });
  it("allows one year of stretch", () => {
    expect(scoreJob({...job, experienceMin: 2}, prefs).skipReason).toBeNull();
  });
  it("skips pay below the floor (monthly pay counted yearly)", () => {
    expect(
      scoreJob(
        {...job, salaryMin: 20000, salaryMax: 30000, salaryPeriod: "month"},
        prefs,
      ).skipReason,
    ).toMatch(/below your minimum/);
    expect(
      scoreJob(
        {...job, salaryMin: 50000, salaryMax: 60000, salaryPeriod: "month"},
        prefs,
      ).skipReason,
    ).toBeNull();
  });
  it("skips poor matches under the minimum score", () => {
    const r = scoreJob(
      {...job, role: "Sales Executive", location: "Kolkata"},
      prefs,
    );
    expect(r.score).toBeLessThan(50);
    expect(r.skipReason).toMatch(/below your minimum of 50/);
  });
  it("counts remote as anywhere", () => {
    expect(scoreJob({...job, location: "Remote"}, prefs).score).toBe(100);
  });
  it("uses 0 years for interns and freshers when not set", () => {
    expect(experienceOf(null, "fresher")).toBe(0);
    expect(experienceOf(null, "experienced")).toBeNull();
    expect(experienceOf(4, "fresher")).toBe(4);
  });
  it("describes the posting for the draft", () => {
    expect(jobPostingText({...job, company: "Northwind"})).toBe(
      "Backend Developer at Northwind, Pune, 0-2 years",
    );
  });
});

describe("user quiet hours", () => {
  it("handles windows across midnight", () => {
    expect(inUserQuietHours(23, 22, 8)).toBe(true);
    expect(inUserQuietHours(7, 22, 8)).toBe(true);
    expect(inUserQuietHours(8, 22, 8)).toBe(false);
    expect(inUserQuietHours(14, 13, 15)).toBe(true);
    expect(inUserQuietHours(10, 9, 9)).toBe(false);
  });
  it("moves a send to the end of the window (IST)", () => {
    expect(
      afterUserQuietHours(
        new Date("2026-03-02T17:30:00Z"),
        22,
        8,
      ).toISOString(),
    ).toBe("2026-03-03T02:30:00.000Z");
    expect(
      afterUserQuietHours(
        new Date("2026-03-03T00:30:00Z"),
        22,
        8,
      ).toISOString(),
    ).toBe("2026-03-03T02:30:00.000Z");
    const noon = new Date("2026-03-03T06:30:00Z");
    expect(afterUserQuietHours(noon, 22, 8)).toBe(noon);
  });
});

describe("Foundit 'Top jobs matching your profile' email (tracked links)", () => {
  const html = readFileSync(
    join(__dirname, "../fixtures/job-alerts/foundit-top-jobs.html"),
    "utf8",
  );

  it("finds all nine jobs by their Apply buttons even though no link looks like a job link", () => {
    const {jobs, expected} = parseAlertEmail("foundit", html);
    expect(expected).toBe(9);
    expect(jobs).toHaveLength(9);
    expect(jobs.map((j) => j.company)).toEqual([
      "coalition against financial crime (cafc)",
      "cxo lanes",
      "Crimson Education",
      "rawwgear",
      "Talent Connections",
      "JobSphere",
      "Guidance Tech & HR Solutions",
      "sja pathway",
      "Guidance Tech & HR Solutions",
    ]);
  });

  it("keeps role and location with the right company, and ignores the header and survey lines", () => {
    const {jobs} = parseAlertEmail("foundit", html);
    expect(jobs[1]).toMatchObject({
      role: "Frontend Developer",
      company: "cxo lanes",
      location: "India",
    });
    expect(jobs[2]).toMatchObject({
      role: "Web Development Support Specialist - Capstone",
      company: "Crimson Education",
      location: "Delhi",
    });
    expect(jobs[6]).toMatchObject({
      company: "Guidance Tech & HR Solutions",
      location: "Delhi & Other Locations",
    });
    expect(
      jobs.some((j) =>
        /relevance|top jobs|view all/i.test(`${j.role} ${j.company}`),
      ),
    ).toBe(false);
  });

  it("keeps each job's own Apply link", () => {
    const {jobs} = parseAlertEmail("foundit", html);
    expect(jobs[0].jobUrl).toContain("click.mail.foundit.in/r/0x9ab");
    expect(new Set(jobs.map((j) => j.jobUrl)).size).toBe(9);
  });

  it("tells the engine when it found fewer jobs than there are buttons, so the AI can finish the job", () => {
    const odd = html.replace(
      "</body>",
      `<table><tr><td><a href="https://click.mail.foundit.in/z">Apply now</a></td></tr></table></body>`,
    );
    const {jobs, expected} = parseAlertEmail("foundit", odd);
    expect(expected).toBe(10);
    expect(jobs).toHaveLength(9);
  });

  it("still reads the old link-style Foundit mail", () => {
    const old = readFileSync(
      join(__dirname, "../fixtures/job-alerts/foundit.html"),
      "utf8",
    );
    const {jobs} = parseAlertEmail("foundit", old);
    expect(jobs.map((j) => j.company)).toEqual([
      "Adventure Works",
      "Proseware",
    ]);
  });
});
