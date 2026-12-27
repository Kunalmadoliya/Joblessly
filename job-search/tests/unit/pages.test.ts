import { describe, expect, it } from "vitest";
import { pageButtons } from "@/lib/pages";

describe("pageButtons", () => {
  it("shows every page when there are few", () => {
    expect(pageButtons(1, 1)).toEqual([1]);
    expect(pageButtons(4, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it("keeps the first, last and current page in five places", () => {
    expect(pageButtons(1, 12)).toEqual([1, 2, 3, null, 12]);
    expect(pageButtons(6, 12)).toEqual([1, null, 6, null, 12]);
    expect(pageButtons(12, 12)).toEqual([1, null, 10, 11, 12]);
    for (let n = 6; n < 30; n++)
      for (let p = 1; p <= n; p++) {
        const b = pageButtons(p, n);
        expect(b).toHaveLength(5);
        expect(b).toContain(p);
      }
  });
});
