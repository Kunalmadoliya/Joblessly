import { getSessionUser } from "@/lib/session";
import { newRedisConnection } from "@/lib/redis";
import { keys } from "@/server/cache/keys";

export const maxDuration = 300;

// Server-sent events: forwards the user's live events (see server/realtime/publish.ts).
// If Redis is down the stream stays open with pings, and ioredis subscribes once it's back.
export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const sub = newRedisConnection();
  // Without a listener, a lost connection logs "Unhandled error event" on every retry.
  sub.on("error", () => undefined);
  const encoder = new TextEncoder();
  let ping: ReturnType<typeof setInterval> | undefined;
  const stop = () => {
    clearInterval(ping);
    sub.disconnect();
  };

  const stream = new ReadableStream({
    start(controller) {
      const send = (s: string) => {
        try {
          controller.enqueue(encoder.encode(s));
        } catch {}
      };
      sub.on("message", (_ch, msg) => send(`data: ${msg}\n\n`));
      // Not awaited: the stream opens at once even if Redis is slow to answer.
      sub.subscribe(keys.userChannel(user.id)).catch(() => undefined);
      send(": connected\n\n");
      ping = setInterval(() => send(": ping\n\n"), 25_000);
      req.signal.addEventListener("abort", () => {
        stop();
        try {
          controller.close();
        } catch {}
      });
    },
    cancel: stop,
  });

  return new Response(stream, {
    headers: { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform", connection: "keep-alive" },
  });
}
