import { beforeEach, describe, expect, it, vi } from "vitest";

// Check the OpenAI client is built with a timeout a step can live with, without calling OpenAI.
const made = vi.hoisted(() => ({ options: [] as Record<string, unknown>[] }));
vi.mock("openai", () => {
  class OpenAI {
    static APIError = class extends Error {};
    embeddings = { create: async () => ({ data: [{ embedding: [0.1] }] }) };
    constructor(opts: Record<string, unknown>) {
      made.options.push(opts);
    }
  }
  return { default: OpenAI };
});

describe("OpenAI client", () => {
  beforeEach(() => {
    process.env.OPENAI_API_KEY = "sk-test";
    process.env.DATABASE_URL ??= "postgres://unused:unused@127.0.0.1:1/unused";
    process.env.BETTER_AUTH_SECRET ??= "unit-test-secret-unit-test-secret-unit-test";
  });

  it("gives up after 60 seconds and retries once, instead of the SDK's 10 minutes and two retries", async () => {
    const { embed, OPENAI_TIMEOUT_MS } = await import("@/server/integrations/openai");
    expect(await embed("hello")).toEqual([0.1]);
    expect(OPENAI_TIMEOUT_MS).toBe(60_000);
    expect(made.options[0]).toMatchObject({ timeout: 60_000, maxRetries: 1 });
  });
});
