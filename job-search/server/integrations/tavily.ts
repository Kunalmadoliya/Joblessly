import "server-only";
import { z } from "zod";
import { env } from "@/lib/env";

const API = "https://api.tavily.com";

const CALL_TIMEOUT_MS = 40_000;

export class TavilyError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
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

export async function extractPages(urls: string[], depth: "basic" | "advanced" = "basic"): Promise<ExtractedPage[]> {
  if (!urls.length) return [];
  const out = await call("/extract", { urls: urls.slice(0, 20), extract_depth: depth, format: "markdown", timeout: 30 }, extractReply);
  return out.results.map((r) => ({ url: r.url, content: r.raw_content ?? "" })).filter((r) => r.content.trim());
}
