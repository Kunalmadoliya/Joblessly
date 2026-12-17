"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import Script from "next/script";
import { useState } from "react";
import { CREDIT_NOTE, PLAN_INCLUDES, PLANS, planPoints, type Meter, type PaidPlanId, type PlanId } from "@/lib/billing/plans";
import { api, ApiError } from "@/lib/client/api";
import { keys, useUsage, type Usage } from "@/lib/client/queries";
import { shortDate } from "./format";
import { AnimatePresence, motion } from "motion/react";
import { CreditMeter } from "./motion";
import { Badge, Button, PageHeader, Panel, cx } from "./ui";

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
  const ids: PlanId[] = ["free", "student", "pro", "power"];

  return (
    <div>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" />
      <PageHeader
        title="Plan"
        description="Seeing phone numbers, sending emails and call reminders are always free. Company searches and AI actions come with your plan."
      />
      <Panel title="What you have left" aside={usage && <Badge variant="soft" className="capitalize">{usage.plan}</Badge>}>
        {usage ? (
          <>
            <div className="grid gap-6 sm:grid-cols-3">
              {(["site", "ai", "email"] as Meter[]).map((k) => (
                <CreditMeter key={k} meter={k} {...usage.meters[k]} />
              ))}
            </div>
            <p className="mt-6 border-t border-line pt-4 text-[13px] text-muted">{creditsNote(usage)}</p>
          </>
        ) : (
          <div className="h-32 animate-pulse rounded-[16px] bg-paper motion-reduce:animate-none" />
        )}
      </Panel>

      <AnimatePresence>
        {msg && (
          <motion.p
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={cx("mt-5 inline-flex rounded-full px-4 py-2 text-[14px] font-semibold", msg.ok ? "bg-ink text-sheet" : "border border-ink")}
            role="status"
          >
            {msg.text}
          </motion.p>
        )}
      </AnimatePresence>

      <h2 className="mt-10 text-[17px] font-semibold">Plans</h2>
      <p className="mt-1 text-[14px] text-muted">Each plan is a 30-day pass. It never renews on its own; buying again starts a fresh 30 days.</p>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2 xl:grid-cols-4">
        {ids.map((id) => {
          const p = PLANS[id];
          const isCurrent = current === id;
          return (
            <section
              key={id}
              aria-label={p.name}
              className={cx(
                "relative flex flex-col rounded-card border p-6 md:p-7",
                isCurrent ? "border-brand bg-sheet" : "border-line bg-sheet",
                highlight === id && !isCurrent && "ring-2 ring-ink ring-offset-4 ring-offset-canvas",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[17px] font-semibold">{p.name}</h3>
                {isCurrent && <Badge variant="solid">Your plan</Badge>}
              </div>
              <p className="tabular mt-5">
                <span className="display text-[44px]">{p.priceLabel}</span>
                {id !== "free" && <span className="text-[14px] text-muted"> for 30 days</span>}
              </p>
              <ul className="mt-5 flex-1 space-y-2.5 border-t border-line pt-4 text-[14px] leading-snug">
                {planPoints(p).map((t) => (
                  <li key={t} className="flex gap-2.5">
                    <span aria-hidden className="mt-[7px] size-1.5 shrink-0 rounded-full bg-brand" />
                    {t}
                  </li>
                ))}
              </ul>
              {id === "free" ? (
                <p className="mt-6 text-[13px] text-muted">Given once at sign-up.</p>
              ) : forGood ? null : (
                <Button tone={isCurrent ? "outline" : "solid"} className="mt-6 h-11 w-full" disabled={busy !== null} onClick={() => buy(id)}>
                  {busy === id ? "Opening checkout…" : isCurrent ? "Buy 30 more days" : `Get ${p.name}`}
                </Button>
              )}
            </section>
          );
        })}
      </div>
      <Panel tone="soft" className="mt-4" title="Free on every plan">
        <ul className="grid gap-x-8 gap-y-2.5 text-[14px] sm:grid-cols-2">
          {PLAN_INCLUDES.map((t) => (
            <li key={t} className="flex gap-2.5">
              <span aria-hidden className="mt-[7px] size-1.5 shrink-0 rounded-full bg-ink/60" />
              {t}
            </li>
          ))}
        </ul>
      </Panel>
      <p className="mt-8 max-w-[70ch] text-[13px] text-muted">
        {CREDIT_NOTE}
      </p>
    </div>
  );
}
