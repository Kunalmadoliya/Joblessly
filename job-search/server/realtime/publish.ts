import "server-only";
import { keys } from "@/server/cache/keys";
import { listHead, publishAndKeep } from "@/server/cache/redis-safe";
import type { AppEvent, TimedEvent } from "./events";

const FEED_SIZE = 50;

/**
 * Tell the user's open tabs something changed, and add it to their feed.
 * Best effort: a live update is never worth failing or delaying the real work,
 * so if Redis is down or slow this gives up after 300 ms and returns.
 */
export async function publish(userId: string, event: AppEvent) {
  const payload = JSON.stringify({ ...event, at: new Date().toISOString() } satisfies TimedEvent);
  await publishAndKeep(keys.userChannel(userId), keys.userFeed(userId), payload, FEED_SIZE);
}

/** The user's recent events, newest first. Empty if Redis is unavailable. */
export async function recentEvents(userId: string): Promise<TimedEvent[]> {
  return (await listHead(keys.userFeed(userId), FEED_SIZE)).flatMap((s) => {
    try {
      return [JSON.parse(s) as TimedEvent];
    } catch {
      return [];
    }
  });
}
