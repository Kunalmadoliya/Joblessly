import { fulfillOrder, markFailed, verifyWebhookSignature } from "@/lib/billing/razorpay";

export async function POST(req: Request) {
  const raw = await req.text();
  const signature = req.headers.get("x-razorpay-signature") ?? "";
  if (!verifyWebhookSignature(raw, signature)) return new Response("Invalid signature", { status: 400 });

  const event = JSON.parse(raw) as {
    event: string;
    payload: { payment?: { entity: { id: string; order_id: string } } };
  };
  const p = event.payload.payment?.entity;
  try {
    if ((event.event === "payment.captured" || event.event === "order.paid") && p) await fulfillOrder(p.order_id, p.id);
    if (event.event === "payment.failed" && p) await markFailed(p.order_id);
  } catch (err) {
    console.error("razorpay webhook", err);
    return new Response("Retry later", { status: 500 });
  }
  return new Response("ok");
}
