import { createHmac, randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PaidPlanId } from "@/lib/billing/plans";
import { hasTestDb } from "./setup";

// Real signatures (with test secrets) and real Postgres; Razorpay's API and Inngest are faked.
const fake = vi.hoisted(() => {
  process.env.RAZORPAY_KEY_ID = "rzp_test_key";
  process.env.RAZORPAY_KEY_SECRET = "test-key-secret";
  process.env.RAZORPAY_WEBHOOK_SECRET = "test-webhook-secret";
  return {
    payments: new Map<string, { orderId: string; amountPaise: number; currency: string; status: string }>(),
    captures: 0,
    sent: [] as { name: string; data: unknown; id?: string }[],
  };
});
vi.mock("@/server/integrations/razorpay", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/integrations/razorpay")>();
  return {
    ...real,
    fetchPayment: async (id: string) => ({ ...fake.payments.get(id)! }),
    capturePayment: async (id: string) => {
      await new Promise((r) => setTimeout(r, 20));
      const p = fake.payments.get(id)!;
      if (p.status === "authorized") {
        p.status = "captured";
        fake.captures++;
      }
      return { ...p };
    },
  };
});
vi.mock("@/server/inngest/client", () => ({
  inngest: {
    send: async (e: { name: string; data: unknown; id?: string }) => {
      fake.sent.push(e);
      return { ids: [] };
    },
  },
}));

describe.skipIf(!hasTestDb)("payments", async () => {
  const { db } = await import("@/lib/db");
  const { entitlements, payments, user } = await import("@/lib/db/schema");
  const svc = await import("@/server/modules/billing/payments.service");
  const { insertPayment } = await import("@/server/modules/billing/payments.repository");
  const { PLANS } = await import("@/lib/billing/plans");

  const sign = (secret: string, payload: string) => createHmac("sha256", secret).update(payload).digest("hex");

  async function newUser() {
    const id = `t_${randomUUID()}`;
    await db.insert(user).values({ id, name: "Test", email: `${id}@test.local` });
    return id;
  }
  /** An order in our database, and a matching authorized payment at "Razorpay". */
  // "lifetime" is an order placed before it stopped being sold (₹1,500), paid late.
  async function newOrder(userId: string, plan: PaidPlanId | "lifetime", paymentOverrides: Partial<{ amountPaise: number; status: string }> = {}) {
    const orderId = `order_${randomUUID()}`;
    const paymentId = `pay_${randomUUID()}`;
    const amountPaise = plan === "lifetime" ? 150_000 : PLANS[plan].pricePaise;
    if (plan === "lifetime") await db.insert(payments).values({ userId, plan, amountPaise, razorpayOrderId: orderId });
    else await insertPayment(userId, plan, amountPaise, orderId);
    fake.payments.set(paymentId, { orderId, amountPaise, currency: "INR", status: "authorized", ...paymentOverrides });
    return { orderId, paymentId, signature: sign("test-key-secret", `${orderId}|${paymentId}`) };
  }
  const ent = async (userId: string) => (await db.select().from(entitlements).where(eq(entitlements.userId, userId)))[0];
  const order = async (orderId: string) => (await db.select().from(payments).where(eq(payments.razorpayOrderId, orderId)))[0];

  beforeEach(() => {
    fake.captures = 0;
    fake.sent.length = 0;
  });

  afterAll(async () => {
    await db.execute(sql`delete from "user" where id like 't\\_%'`);
  });

  it("applies a plan once when the checkout callback and the webhook arrive together", async () => {
    const userId = await newUser();
    const o = await newOrder(userId, "pro");
    const input = { razorpay_order_id: o.orderId, razorpay_payment_id: o.paymentId, razorpay_signature: o.signature };

    const [a, b, c] = await Promise.all([
      svc.confirmCheckout(userId, input),
      svc.handlePaymentEvent({ event: "payment.captured", orderId: o.orderId, paymentId: o.paymentId }),
      svc.confirmCheckout(userId, input),
    ]);
    expect(a).toEqual({ plan: "pro" });
    expect(c).toEqual({ plan: "pro" });
    expect(["fulfilled", "already_paid"]).toContain(b.status);
    expect(fake.captures).toBe(1);
    expect((await order(o.orderId)).status).toBe("paid");
    expect((await ent(userId)).plan).toBe("pro");
  });

  it("never lets a pass overwrite an old Lifetime order paid late, even when both are applied at once", async () => {
    for (let i = 0; i < 8; i++) {
      const userId = await newUser();
      await db.insert(entitlements).values({ userId }); // an existing (free) plan row
      const life = await newOrder(userId, "lifetime");
      const pro = await newOrder(userId, "pro");
      await Promise.all([svc.fulfillPayment(life.orderId, life.paymentId), svc.fulfillPayment(pro.orderId, pro.paymentId)]);
      expect(await ent(userId)).toMatchObject({ plan: "power", periodEnd: null });
    }
  });

  it("applies one order exactly once, however many times it's fulfilled at once", async () => {
    for (let i = 0; i < 8; i++) {
      const userId = await newUser();
      const o = await newOrder(userId, "pro", { status: "captured" });
      const results = await Promise.all(Array.from({ length: 4 }, () => svc.fulfillPayment(o.orderId, o.paymentId)));
      expect(results.filter((r) => r && !r.already)).toHaveLength(1);
    }
  });

  it("refuses a payment whose amount doesn't match the order", async () => {
    const userId = await newUser();
    const o = await newOrder(userId, "power", { amountPaise: 100 });
    await expect(
      svc.confirmCheckout(userId, { razorpay_order_id: o.orderId, razorpay_payment_id: o.paymentId, razorpay_signature: o.signature }),
    ).rejects.toMatchObject({ status: 400, code: "payment_mismatch" });
    await expect(svc.handlePaymentEvent({ event: "order.paid", orderId: o.orderId, paymentId: o.paymentId })).rejects.toThrow(/does not match/);
    expect((await order(o.orderId)).status).toBe("created");
    expect(await ent(userId)).toBeUndefined();
  });

  it("refuses another user's order and a forged checkout signature", async () => {
    const userId = await newUser();
    const other = await newUser();
    const o = await newOrder(userId, "pro");
    const input = { razorpay_order_id: o.orderId, razorpay_payment_id: o.paymentId, razorpay_signature: o.signature };
    await expect(svc.confirmCheckout(other, input)).rejects.toMatchObject({ status: 404 });
    await expect(svc.confirmCheckout(userId, { ...input, razorpay_signature: "0".repeat(64) })).rejects.toMatchObject({ status: 400, code: "bad_signature" });
    expect((await order(o.orderId)).status).toBe("created");
  });

  it("acknowledges a paid order that isn't in the database instead of failing forever", async () => {
    expect(await svc.handlePaymentEvent({ event: "order.paid", orderId: "order_gone", paymentId: "pay_gone" })).toEqual({ status: "unknown_order" });
  });

  it("marks an unpaid order failed, but a later success still applies", async () => {
    const userId = await newUser();
    const o = await newOrder(userId, "pro");
    await svc.handlePaymentEvent({ event: "payment.failed", orderId: o.orderId, paymentId: o.paymentId });
    expect((await order(o.orderId)).status).toBe("failed");
    await svc.handlePaymentEvent({ event: "payment.captured", orderId: o.orderId, paymentId: o.paymentId });
    expect((await order(o.orderId)).status).toBe("paid");
  });

  it("webhook: checks the signature, rejects bad JSON, and queues only events it acts on", async () => {
    const body = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_1", order_id: "order_1" } } } });
    const good = sign("test-webhook-secret", body);

    expect(await svc.receiveWebhook(body, "0".repeat(64), "evt_1")).toBe(400);
    expect(await svc.receiveWebhook("{not json", sign("test-webhook-secret", "{not json"), "evt_2")).toBe(400);
    const other = JSON.stringify({ event: "refund.created", payload: {} });
    expect(await svc.receiveWebhook(other, sign("test-webhook-secret", other), "evt_3")).toBe(200);
    expect(fake.sent).toHaveLength(0);

    expect(await svc.receiveWebhook(body, good, "evt_4")).toBe(200);
    expect(fake.sent).toEqual([
      expect.objectContaining({ name: "billing/razorpay.event", id: "rzp-evt_4", data: { event: "payment.captured", orderId: "order_1", paymentId: "pay_1" } }),
    ]);
  });
});
