import "server-only";
import { z } from "zod";
import { env } from "@/lib/env";

// Tavily reads websites for us. Credits (docs.tavily.com/documentation/api-credits):
// map: 1 credit per 10 pages found; extract (basic): 1 credit per 5 pages read.
// Failed maps and failed page reads cost nothing.

const API = "https://api.tavily.com";

/** Each call's own limit, under the Inngest step's. Tavily's timeout is a little shorter, so it answers first. */
const CALL_TIMEOUT_MS = 40_000;

export class TavilyError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
  /** Wrong key (401) or out of credits (432, 433): retrying won't help. */
  get permanent() {
    return this.status === 401 || this.status === 432 || this.status === 433;
  }
}

async function call<T>(path: string, body: Record<string, unknown>, shape: z.ZodType<T>): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env().TAVILY_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
  });
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = (json as { detail?: { error?: string } } | null)?.detail?.error;
    throw new TavilyError(`Tavily ${path} failed (${res.status})${detail ? `: ${detail}` : ""}`, res.status);
  }
  return shape.parse(json);
}

const mapReply = z.object({ results: z.array(z.string()).default([]) });

/** The site's pages, starting from `url`, without leaving the site. */
export async function mapSite(url: string, opts: { limit: number; excludePaths?: string[] }) {
  const out = await call(
    "/map",
    { url, max_depth: 1, max_breadth: 60, limit: opts.limit, allow_external: false, exclude_paths: opts.excludePaths, timeout: 30 },
    mapReply,
  );
  return out.results;
}

const extractReply = z.object({
  results: z.array(z.object({ url: z.string(), raw_content: z.string().nullable().default("") })).default([]),
  failed_results: z.array(z.object({ url: z.string(), error: z.string().optional() })).default([]),
});

export type ExtractedPage = { url: string; content: string };

/** Read up to 20 pages as markdown. Pages that fail are left out (and aren't charged). */
export async function extractPages(urls: string[]): Promise<ExtractedPage[]> {
  if (!urls.length) return [];
  const out = await call("/extract", { urls: urls.slice(0, 20), extract_depth: "basic", format: "markdown", timeout: 30 }, extractReply);
  return out.results.map((r) => ({ url: r.url, content: r.raw_content ?? "" })).filter((r) => r.content.trim());
}
