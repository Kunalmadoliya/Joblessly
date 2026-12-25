import { receiveInbound } from "@/server/modules/inbound/inbound.service";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const status = await receiveInbound(body, { authorization: req.headers.get("authorization"), key: new URL(req.url).searchParams.get("key") });
    return new Response(status === 200 ? "ok" : "Not accepted", { status });
  } catch (err) {
    console.error("inbound mail", err);
    return new Response("Retry later", { status: 500 });
  }
}
