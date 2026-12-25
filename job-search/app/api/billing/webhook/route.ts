import { receiveWebhook } from "@/server/modules/billing/payments.service";

export async function POST(req: Request) {
  try {
    const status = await receiveWebhook(await req.text(), req.headers.get("x-razorpay-signature") ?? "", req.headers.get("x-razorpay-event-id"));
    return new Response(status === 200 ? "ok" : "Invalid request", { status });
  } catch (err) {
    console.error("razorpay webhook", err);
    return new Response("Retry later", { status: 500 });
  }
}
