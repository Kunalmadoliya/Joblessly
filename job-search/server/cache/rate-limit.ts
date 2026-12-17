import "server-only";
import { HttpError } from "@/lib/api";
import { keys } from "./keys";
import { incrementWindow } from "./redis-safe";

/**
 * Allow at most `max` calls per `windowSec` for this key, else 429.
 * If Redis doesn't answer, the call is allowed: rate limits only slow down abuse,
 * while credits (in Postgres) are what actually cap usage.
 */
export async function rateLimit(name: string, max: number, windowSec: number, what: string) {
  const count = await incrementWindow(keys.rateLimit(name, Math.floor(Date.now() / 1000 / windowSec)), windowSec);
  if (count !== null && count > max) throw new HttpError(429, `You've reached the limit of ${max} ${what}. Try again later.`, "rate_limited");
}
