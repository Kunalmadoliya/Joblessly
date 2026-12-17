import { handlePaymentEvent } from "@/server/modules/billing/payments.service";
import { inngest } from "../client";
import { paymentEventReceived } from "../events";

export const handlePayment = inngest.createFunction(
  {
    id: "handle-payment",
    triggers: [paymentEventReceived],
    retries: 5,
    // One payment change at a time per order.
    concurrency: [{ key: "event.data.orderId", limit: 1 }],
  },
  async ({ event, step }) => step.run("apply", () => handlePaymentEvent(event.data)),
);
