import { describe, expect, it } from "vitest";
import { emailProblems, searchProblem } from "@/lib/email-fields";
import { emailEditInput, searchInput } from "@/lib/validators";

const good = { toAddress: "hr@northwind.co.in", subject: "Frontend developer", body: "Hello, I am writing about a role." };

describe("checks in the browser match the server's", () => {
  it.each([
    [good],
    ...["", "hr", "hr@", "hr@northwind", "a b@northwind.com", "hr@northwind..com", ".hr@northwind.com", "hr.@northwind.com", "h..r@northwind.com", "hr+jobs@northwind.com", "o'neil@northwind.com", "HR_team-1@sub.northwind.io", "hr@-northwind.com", "hr@north_wind.com", " hr@northwind.com", "hr@northwind.c"].map((toAddress) => [{ ...good, toAddress }]),
    ...["", "  ab  ", "abc", "x".repeat(140), "x".repeat(141)].map((subject) => [{ ...good, subject }]),
    ...["", " ".repeat(40), "x".repeat(19), "x".repeat(20), "x".repeat(4000), "x".repeat(4001)].map((body) => [{ ...good, body }]),
  ])("%j", (value) => {
    const server = emailEditInput.safeParse(value);
    const fields = server.success ? [] : [...new Set(server.error.issues.map((i) => i.path[0]))];
    expect(Object.keys(emailProblems(value))).toEqual(fields);
  });

  it.each(["", " a ", "ab", "x".repeat(120), "x".repeat(121)])("search %j", (query) => {
    expect(searchProblem(query) === null).toBe(searchInput.safeParse({ query }).success);
  });
});
