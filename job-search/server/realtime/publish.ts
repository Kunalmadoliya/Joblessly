import "server-only";
import { keys } from "@/server/cache/keys";
import { listHead, publishAndKeep } from "@/server/cache/redis-safe";
import type { AppEvent, TimedEvent } from "./events";

const FEED_SIZE = 50;

export async function publish(userId: string, event: AppEvent) {
  const payload = JSON.stringify({ ...event, at: new Date().toISOString() } satisfies TimedEvent);
  await publishAndKeep(keys.userChannel(userId), keys.userFeed(userId), payload, FEED_SIZE);
}

export async function recentEvents(userId: string): Promise<TimedEvent[]> {
  return (await listHead(keys.userFeed(userId), FEED_SIZE)).flatMap((s) => {
    try {
      return [JSON.parse(s) as TimedEvent];
    } catch {
      return [];
    }
  });
}
