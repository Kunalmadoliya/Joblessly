import { describe, expect, it } from "vitest";
import { aiReplyAccepted, isAtsSender, isBulk, isJobBoard, looksJobRelated } from "@/server/modules/inbox/mail-signals";

describe("job email signals", () => {
  it("knows hiring-tool senders, including company subdomains", () => {
    expect(isAtsSender("greenhouse.io")).toBe(true);
    expect(isAtsSender("us.greenhouse-mail.io")).toBe(true);
    expect(isAtsSender("acme.myworkday.com")).toBe(true);
    expect(isAtsSender("hire.lever.co")).toBe(true);
    expect(isAtsSender("darwinbox.in")).toBe(true);
    expect(isAtsSender("notlever.co")).toBe(false);
    expect(isAtsSender("gmail.com")).toBe(false);
  });

  it("knows job boards", () => {
    expect(isJobBoard("jobalerts.naukri.com")).toBe(true);
    expect(isJobBoard("foundit.in")).toBe(true);
    expect(isJobBoard("google.com")).toBe(false);
  });

  it("spots application and interview mail", () => {
    expect(looksJobRelated("Your application for Frontend Developer", "")).toBe(true);
    expect(looksJobRelated("Interview invitation", "")).toBe(true);
    expect(looksJobRelated("Re: Introduction", "Could you share your CV and notice period?")).toBe(true);
    expect(looksJobRelated("Update", "Unfortunately we will not be moving forward")).toBe(true);
    expect(looksJobRelated("Online test link - Round 1", "")).toBe(true);
  });

  it("leaves everyday mail alone", () => {
    expect(looksJobRelated("Security alert", "A new sign-in on Windows")).toBe(false);
    expect(looksJobRelated("Your order has shipped", "Track your package")).toBe(false);
    expect(looksJobRelated("Your OTP is 482913", "Do not share it")).toBe(false);
    expect(looksJobRelated("Weekend plans?", "Are you free on Sunday")).toBe(false);
    expect(looksJobRelated("Happy birthday!", "Have a great day")).toBe(false);
  });

  it("treats newsletters and promotions as bulk", () => {
    expect(isBulk({ headers: { "list-unsubscribe": "<mailto:x@y.com>" }, labelIds: [] })).toBe(true);
    expect(isBulk({ headers: { precedence: "bulk" }, labelIds: [] })).toBe(true);
    expect(isBulk({ headers: {}, labelIds: ["CATEGORY_PROMOTIONS"] })).toBe(true);
    expect(isBulk({ headers: {}, labelIds: ["INBOX", "CATEGORY_UPDATES"] })).toBe(false);
  });

  it("needs the AI to be sure before calling unknown mail a company reply", () => {
    expect(aiReplyAccepted(0.6, { companyId: null, ats: false })).toBe(false);
    expect(aiReplyAccepted(0.85, { companyId: null, ats: false })).toBe(true);
    expect(aiReplyAccepted(0.55, { companyId: null, ats: true })).toBe(true);
    expect(aiReplyAccepted(0.1, { companyId: "c1", ats: false })).toBe(true);
  });
});
