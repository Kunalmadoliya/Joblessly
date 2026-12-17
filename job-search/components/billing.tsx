"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import Script from "next/script";
import { useState } from "react";
import { METER_LABEL, PLANS, type Meter, type PaidPlanId, type PlanId } from "@/lib/billing/plans";
import { api, ApiError } from "@/lib/client/api";
import { keys, useUsage, type Usage } from "@/lib/client/queries";
import { shortDate } from "./format";
import { Badge, Button, Card, cx } from "./ui";

type Order = { orderId: string; amount: number; currency: string; keyId: string; name: string; email: string };
type RazorpayResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open: () => void; on: (ev: string, cb: (r: { error: { description: string } }) => void) => void };
  }
}

/** One line about when credits refill, for the plan the user is on. */
export function creditsNote(u: Pick<Usage, "window" | "resetsAt">) {
  if (u.window === "pass" && u.resetsAt) return `Your pass ends ${shortDate(u.resetsAt)}.`;
  if (u.window === "month" && u.resetsAt) return `Power for good: credits refill ${shortDate(u.resetsAt)}.`;
  return "Free credits are given once, not every month.";
}

export function Billing() {
  const { data: usage } = useUsage();
  const qc = useQueryClient();
  const highlight = useSearchParams().get("plan");
  const [busy, setBusy] = useState<PlanId | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function buy(plan: PaidPlanId) {
    setMsg(null);
    setBusy(plan);
    try {
      if (!window.Razorpay) throw new ApiError("Checkout didn't load. Check your connection and try again.", 0);
      const order = await api<Order>("/api/billing/order", { method: "POST", json: { plan } });
      const rzp = new window.Razorpay({
        key: order.keyId,
        order_id: order.orderId,
        amount: order.amount,
        currency: order.currency,
        name: "Joblessly",
        description: `${PLANS[plan].name}: ${PLANS[plan].blurb}`,
        prefill: { name: order.name, email: order.email },
        theme: { color: "#ea580c" },
        handler: async (res: RazorpayResponse) => {
          try {
            await api("/api/billing/verify", { method: "POST", json: res });
            setMsg({ ok: true, text: `Payment received. You're on ${PLANS[plan].name}.` });
            qc.invalidateQueries({ queryKey: keys.usage });
          } catch (e) {
            setMsg({ ok: false, text: e instanceof Error ? e.message : "We couldn't confirm the payment yet. It applies within a few minutes." });
          } finally {
            setBusy(null);
          }
        },
        modal: { ondismiss: () => setBusy(null) },
      });
      rzp.on("payment.failed", (r) => {
        setMsg({ ok: false, text: `Payment failed: ${r.error.description}. You weren't charged.` });
        setBusy(null);
      });
      rzp.open();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Checkout failed." });
      setBusy(null);
    }
  }

  const current = usage?.plan;
  const forGood = usage?.window === "month"; // an old Lifetime purchase: Power for good
  const cards: { id: PlanId; variant: "plain" | "soft" | "inverse"; note: string }[] = [
    { id: "free", variant: "plain", note: "Given once, to try it out" },
    { id: "student", variant: "soft", note: "Buying again starts a fresh 30-day pass" },
    { id: "pro", variant: "soft", note: "Buying again starts a fresh 30-day pass" },
    { id: "power", variant: "inverse", note: "Buying again starts a fresh 30-day pass" },
  ];

  return (
    <div>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" />
      <h1 className="display text-[clamp(2.6rem,6vw,4.5rem)]">Credits</h1>
      <p className="mt-3 max-w-[60ch] text-[16px] text-muted">
        Phone numbers, sending emails and call reminders are always free. Searching a company and AI drafts or web searches use credits.
      </p>
      {usage && (
        <Card className="mt-6 grid gap-5 p-6 sm:grid-cols-3 md:p-8">
          {(["site", "email", "ai"] as Meter[]).map((k) => {
            const m = usage.meters[k];
            const left = Math.max(0, m.limit - m.used);
            return (
              <div key={k}>
                <p className="display tabular text-[44px] leading-none">{left}<span className="text-[20px] text-muted"> / {m.limit}</span></p>
                <p className="mt-2 text-[14px] font-semibold">{METER_LABEL[k].many.charAt(0).toUpperCase() + METER_LABEL[k].many.slice(1)} left{k === "email" ? " today" : ""}</p>
              </div>
            );
          })}
          <p className="text-[13px] text-muted sm:col-span-3">
            {creditsNote(usage)} Emails are free; the daily cap keeps your Gmail safe.
          </p>
        </Card>
      )}
      {msg && (
        <p className={cx("mt-5 inline-flex rounded-full px-4 py-2 text-[15px] font-semibold", msg.ok ? "bg-ink text-sheet" : "border border-ink")} role="status">
          {msg.text}
        </p>
      )}

      <div className="stagger mt-8 grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ id, variant, note }) => {
          const p = PLANS[id];
          const dark = variant === "inverse";
          const isCurrent = current === id;
          return (
            <Card key={id} variant={variant} className={cx("relative flex flex-col p-8", highlight === id && !isCurrent && "ring-2 ring-ink ring-offset-4")}>
              {isCurrent && <Badge variant={dark ? "outline" : "solid"} className={cx("absolute right-6 top-6", dark && "border-sheet text-sheet")}>Current</Badge>}
              <h2 className="text-[18px] font-semibold">{p.name}</h2>
              <p className="display tabular mt-6 text-[56px]">{p.priceLabel}{id !== "free" && <span className="text-[20px] text-muted">/30 days</span>}</p>
              <p className={cx("mt-2 text-[15px] font-semibold", dark ? "text-veil-soft" : "text-muted")}>{p.blurb}</p>
              <p className={cx("mt-1 flex-1 text-[13px]", dark ? "text-veil" : "text-muted")}>{note}</p>
              {id !== "free" && !forGood && (
                <Button tone={dark ? "inverse" : "solid"} size="lg" className="mt-8 w-full" disabled={busy !== null} onClick={() => buy(id)}>
                  {busy === id ? "Opening checkout…" : isCurrent ? "Recharge again" : `Get ${p.name} for ${p.priceLabel}`}
                </Button>
              )}
            </Card>
          );
        })}
      </div>
      <p className="mt-8 max-w-[70ch] text-[13px] text-muted">
        Payments are handled by Razorpay (UPI, cards, netbanking). Joblessly never sees your card details. Your plan changes only after
        Razorpay&rsquo;s signature is checked on our server.
      </p>
    </div>
  );
}
