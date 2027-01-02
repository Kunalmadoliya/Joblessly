import { describe, expect, it } from "vitest";
import { extractContacts, settleContacts, type FoundContact } from "@/server/modules/companies/crawler/contact-extractor";
import { countryOfDomain, dropRepeatedPhones, phoneCountry, readLocalPhone } from "@/server/modules/companies/phones";

const phonesOn = (body: string, domain: string) =>
  extractContacts(`<html><body>${body}</body></html>`, `https://${domain}/contact`, domain).contacts.filter((c) => c.kind === "phone").map((c) => c.value).sort();
const phone = (value: string) => ({ kind: "phone", value });

describe("countryOfDomain", () => {
  it.each([["acme.in", "IN"], ["acme.co.in", "IN"], ["acme.co.uk", "GB"], ["acme.com.au", "AU"], ["acme.com", null], ["acme.io", null], ["acme.ai", null], [null, null]])("%s is %s", (domain, country) =>
    expect(countryOfDomain(domain)).toBe(country),
  );
});

describe("numbers written without a country code", () => {
  it("reads an American number as American, not as +91", () => {
    expect(phonesOn(`<p>Call us: (727) 512-8646</p>`, "acme.com")).toEqual(["+17275128646"]);
  });
  it("uses the country the rest of the page shows", () => {
    expect(phonesOn(`<p>Call +1 415 555 2671 or call 650 253 0000</p>`, "acme.com")).toEqual(["+14155552671", "+16502530000"]);
    expect(phonesOn(`<p>Call +44 20 7946 0991. London office 020 7946 0958</p>`, "acme.com")).toEqual(["+442079460958", "+442079460991"]);
  });
  it("uses the country of the website address", () => {
    expect(phonesOn(`<p>Phone 020 7946 0958</p>`, "acme.co.uk")).toEqual(["+442079460958"]);
    expect(phonesOn(`<p>Phone 98765 43210</p>`, "acme.co.uk")).toEqual(["+919876543210"]);
  });
  it("still reads Indian numbers as Indian", () => {
    expect(phonesOn(`<p>Call 7275128646</p>`, "acme.in")).toEqual(["+917275128646"]);
    expect(phonesOn(`<p>Call 72751 28646</p>`, "acme.com")).toEqual(["+917275128646"]);
    expect(readLocalPhone("(080) 4567-8901", null)).toBe("+918045678901");
  });
});

describe("the same number under +1 and +91", () => {
  it("shows one number when the page has it with and without the code", () => {
    expect(phonesOn(`<a href="tel:7275128646">Call</a><p>Phone +1 (727) 512-8646</p>`, "acme.com")).toEqual(["+17275128646"]);
    expect(phonesOn(`<a href="tel:7275128646">Call</a><p>Phone +91 72751 28646</p>`, "acme.com")).toEqual(["+917275128646"]);
  });
  it("settles a number from one page with what another page says", () => {
    const at = { kind: "phone" as const, label: null, sourceUrl: "https://acme.com", confidence: 50 };
    const found: FoundContact[] = [{ ...at, value: "+917275128646", local: "727 512 8646" }, { ...at, value: "+14155552671" }];
    expect(settleContacts(found, "acme.com").map((c) => c.value).sort()).toEqual(["+14155552671", "+17275128646"]);
  });
  it("cleans up numbers saved by older searches", () => {
    const both = [phone("+917275128646"), phone("+17275128646")];
    expect(dropRepeatedPhones(both, { domain: "acme.com" })).toEqual([phone("+17275128646")]);
    expect(dropRepeatedPhones(both, { domain: "acme.in" })).toEqual([phone("+917275128646")]);
    expect(dropRepeatedPhones(both, { domain: "acme.com", about: "A software company based in Jaipur, India." })).toEqual([phone("+917275128646")]);
    expect(dropRepeatedPhones([...both, phone("+918045678901")], { domain: "acme.com" })).toEqual([phone("+917275128646"), phone("+918045678901")]);
  });
  it("leaves different numbers and emails alone", () => {
    const rows = [phone("+917275128646"), phone("+14155552671"), { kind: "email", value: "hr@acme.com" }];
    expect(dropRepeatedPhones(rows, { domain: "acme.com" })).toBe(rows);
  });
});

it("names the country of a number", () => {
  expect(phoneCountry("+17275128646")).toBe("United States");
  expect(phoneCountry("+14165550123")).toBe("Canada");
  expect(phoneCountry("+18001234567")).toBe("US or Canada");
  expect(phoneCountry("+918045678901")).toBe("India");
  expect(phoneCountry("not a number")).toBeNull();
});
