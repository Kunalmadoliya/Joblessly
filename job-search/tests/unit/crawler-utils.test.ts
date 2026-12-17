import { describe, expect, it } from "vitest";
import { normalizeDomain } from "@/server/modules/companies/crawler/domain";
import { parseRobots } from "@/server/modules/companies/crawler/robots";
import { isPrivateIp } from "@/server/modules/companies/crawler/safe-fetch";

describe("normalizeDomain", () => {
  it.each([
    ["acme.in", "acme.in"],
    ["https://www.Acme.co.in/about?x=1", "acme.co.in"],
    ["  ACME.COM ", "acme.com"],
    ["http://jobs.acme.io", "jobs.acme.io"],
  ])("%s -> %s", (input, out) => expect(normalizeDomain(input)).toBe(out));

  it.each(["Acme Technologies", "acme", "acme .in", ""])("rejects %j", (input) => expect(normalizeDomain(input)).toBeNull());
});

describe("parseRobots", () => {
  it("allows everything when the file is empty", () => {
    expect(parseRobots("")("/anything")).toBe(true);
  });

  it("applies rules for * and lets the longest match win", () => {
    const allowed = parseRobots(["User-agent: *", "Disallow: /private", "Allow: /private/careers", "Disallow: /tmp*"].join("\n"));
    expect(allowed("/private/data")).toBe(false);
    expect(allowed("/private/careers/open")).toBe(true);
    expect(allowed("/tmp/x")).toBe(false);
    expect(allowed("/about")).toBe(true);
  });

  it("ignores groups for other bots and obeys our own", () => {
    const allowed = parseRobots(["User-agent: Googlebot", "Disallow: /", "", "User-agent: JoblesslyBot", "Disallow: /team"].join("\n"));
    expect(allowed("/")).toBe(true);
    expect(allowed("/team")).toBe(false);
  });

  it("shares rules across stacked user-agent lines", () => {
    const allowed = parseRobots(["User-agent: Googlebot", "User-agent: *", "Disallow: /admin"].join("\n"));
    expect(allowed("/admin")).toBe(false);
  });
});

describe("isPrivateIp (SSRF guard)", () => {
  it.each(["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1"])(
    "blocks %s",
    (ip) => expect(isPrivateIp(ip)).toBe(true),
  );
  it.each(["8.8.8.8", "172.32.0.1", "103.21.244.1", "2606:4700::1111"])("allows %s", (ip) => expect(isPrivateIp(ip)).toBe(false));
});
