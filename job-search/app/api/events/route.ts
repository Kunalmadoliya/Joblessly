import { getSessionUser } from "@/lib/session";
import { userChannel } from "@/lib/queue/events";
import { newRedisConnection } from "@/lib/redis";

export const maxDuration = 300;

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const sub = newRedisConnection();
  const encoder = new TextEncoder();
  let ping: ReturnType<typeof setInterval>;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (s: string) => {
        try {
          controller.enqueue(encoder.encode(s));
        } catch {}
      };
      sub.on("message", (_ch, msg) => send(`data: ${msg}\n\n`));
      await sub.subscribe(userChannel(user.id));
      send(": connected\n\n");
      ping = setInterval(() => send(": ping\n\n"), 25_000);
      req.signal.addEventListener("abort", () => {
        clearInterval(ping);
        sub.disconnect();
        try {
          controller.close();
        } catch {}
      });
    },
    cancel() {
      clearInterval(ping);
      sub.disconnect();
    },
  });

  return new Response(stream, {
    headers: { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform", connection: "keep-alive" },
  });
}
