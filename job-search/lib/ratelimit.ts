import { redis } from "./redis";
import { HttpError } from "./api";

export async function rateLimit(key: string, max: number, windowSec: number, what: string) {
  const k = `rl:${key}:${Math.floor(Date.now() / 1000 / windowSec)}`;
  const n = await redis().multi().incr(k).expire(k, windowSec).exec();
  const count = Number(n?.[0]?.[1] ?? 0);
  if (count > max) throw new HttpError(429, `You've reached the limit of ${max} ${what}. Try again later.`, "rate_limited");
}
