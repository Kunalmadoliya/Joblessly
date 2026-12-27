import { describe, expect, it } from "vitest";
import { fitsRoles, readBrief } from "@/lib/company-brief";

const brief = (b: Partial<Parameters<typeof readBrief>[0]>) => readBrief({ summary: "", industry: "", sizeHint: "", hiringRoles: [], ...b });

describe("readBrief", () => {
  it("leads with the first sentence and drops the ones that say nothing", () => {
    const b = brief({ summary: "Acme makes billing software for hospitals. The site states the company is in Plano, Texas. Company size is not stated." });
    expect(b.lead).toBe("Acme makes billing software for hospitals.");
    expect(b.rest).toBe("The site states the company is in Plano, Texas.");
  });

  it("does not split at company suffixes or domains", () => {
    const b = brief({ summary: "Polaris Aviation Pvt. Ltd. is a charter company. Specker (specker.ai) runs from Acme Inc. The Bangalore office is new." });
    expect(b.lead).toBe("Polaris Aviation Pvt. Ltd. is a charter company.");
  });

  it("keeps a long sentence that has facts beside the missing part", () => {
    const s = "It works with startups and small businesses across India and the United Arab Emirates, and also with partners, but it does not state where it is based.";
    expect(brief({ summary: `Acme does cloud work. ${s}` }).rest).toBe(s);
  });

  it("still shows a summary made only of missing facts", () => {
    expect(brief({ summary: "Products are not stated." }).lead).toBe("Products are not stated.");
  });

  it("splits the industry into tags and hides unknown values", () => {
    expect(brief({ industry: "Healthcare analytics, revenue cycle management, and health technology" }).tags).toEqual(["Healthcare analytics", "Revenue cycle management", "Health technology"]);
    expect(brief({ industry: "Cloud consulting and cloud/AI engineering services" }).tags).toEqual(["Cloud consulting and cloud/AI engineering services"]);
    const none = brief({ industry: "Not stated", sizeHint: "Not stated", hiringRoles: ["Not stated"] });
    expect([none.tags, none.size, none.roles]).toEqual([[], null, []]);
    expect(brief({ sizeHint: "50-200 people" }).size).toBe("50-200 people");
  });

  it("names one role per chip", () => {
    expect(brief({ hiringRoles: ["Medical coders", "medical coder", "Sales", "Operations", "growth / marketing roles", "UX/UI designer", "Pilots"] }).roles).toEqual(["Medical coder", "Sales", "Operations", "Growth / marketing", "UX/UI designer", "Pilot"]);
  });
});

describe("fitsRoles", () => {
  it("matches on the telling word, not on engineer or manager", () => {
    expect(fitsRoles("Front-end engineer", "Frontend developer, React developer")).toBe(true);
    expect(fitsRoles("Security engineer", "Backend engineer")).toBe(false);
    expect(fitsRoles("Product manager", "")).toBe(false);
  });
});
