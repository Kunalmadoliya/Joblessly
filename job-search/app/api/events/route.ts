import { getSessionUser } from "@/lib/session";
import { newRedisConnection } from "@/lib/redis";
import { keys } from "@/server/cache/keys";

export const maxDuration = 300;

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const sub = newRedisConnection();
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
      sub.subscribe(keys.userChannel(user.id)).catch(() => undefined);
      send(": connected\n\n");
      ping = setInterval(() => send(": ping\n\n"), 25_000);
      const close = () => {
        clearTimeout(limit);
        stop();
        try {
          controller.close();
        } catch {}
      };
      const limit = setTimeout(() => {
        send("retry: 1000\n\n");
        close();
      }, (maxDuration - 15) * 1000);
      req.signal.addEventListener("abort", close);
    },
    cancel: stop,
  });

  return new Response(stream, {
    headers: { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform", connection: "keep-alive" },
  });
}
