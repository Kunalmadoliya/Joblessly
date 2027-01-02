"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import Script from "next/script";
import { useState } from "react";
import { PLAN_INCLUDES, PLANS, planPoints, type Meter, type PaidPlanId, type PlanId } from "@/lib/billing/plans";
import { api, ApiError } from "@/lib/client/api";
import { keys, useUsage, type Usage } from "@/lib/client/queries";
import { shortDate } from "./format";
import { AnimatePresence, motion } from "motion/react";
import { CreditMeter } from "./motion";
import { CreditUnitsTable } from "./credit-units";
import { Badge, Button, PageHeader, Panel, cx } from "./ui";

type Order = { orderId: string; amount: number; currency: string; keyId: string; name: string; email: string };
type RazorpayResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open: () => void; on: (ev: string, cb: (r: { error: { description: string } }) => void) => void };
  }
}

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
        theme: { color: "#0a72e8" },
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
  const forGood = usage?.window === "month";
  const ids: PlanId[] = ["free", "student", "pro", "power"];
  // Phones show one plan at a time, starting with the one they came for, then their own.
  const [picked, setPicked] = useState<PlanId | null>(null);
  const shown = picked ?? ids.find((id) => id === highlight) ?? (current && current !== "free" ? current : "pro");

  return (
    <div>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" />
      <PageHeader
        title="Plan"
        description="Company searches, AI email drafts and resume scans come with your plan. The rest is free."
      />
      <Panel title="What you have left" aside={usage && <Badge variant="soft" className="capitalize">{usage.plan}</Badge>}>
        {usage ? (
          <>
            <div className="grid grid-cols-2 gap-x-5 gap-y-6 sm:gap-6 lg:grid-cols-4">
              {(["site", "draft", "resume_scan", "email"] as Meter[]).map((k) => (
                <CreditMeter key={k} meter={k} {...usage.meters[k]} />
              ))}
            </div>
            <p className="mt-6 border-t border-line pt-4 text-[13px] text-muted">{creditsNote(usage)}</p>
          </>
        ) : (
          <div className="tile h-32 animate-pulse rounded-xl motion-reduce:animate-none" />
        )}
      </Panel>

      <AnimatePresence>
        {msg && (
          <motion.p
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={cx("mt-5 inline-flex rounded-[10px] px-4 py-2 text-[14px] font-semibold", msg.ok ? "bg-brand-tint text-brand-soft" : "border border-line-strong bg-sheet")}
            role="status"
          >
            {msg.text}
          </motion.p>
        )}
      </AnimatePresence>

      <h2 className="mt-10 font-display text-[20px] font-semibold tracking-[-0.02em]">Plans</h2>
      <p className="mt-1 text-[14px] text-muted">30-day pass. Never auto-renews.</p>
      <div role="group" aria-label="Choose a plan to view" className="mt-4 grid grid-cols-4 gap-1 rounded-2xl bg-line/60 p-1 md:hidden">
        {ids.map((id) => (
          <button key={id} type="button" aria-pressed={shown === id} onClick={() => setPicked(id)} className={cx("min-h-13 min-w-0 rounded-xl py-1.5 text-[13px] transition-colors", shown === id ? "bg-sheet text-ink shadow-sm ring-1 ring-line" : "text-muted")}>
            {PLANS[id].name}
            <span className="tabular block text-[15px] font-semibold">{PLANS[id].priceLabel}</span>
          </button>
        ))}
      </div>
      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 max-md:mt-3 md:grid-cols-2 xl:grid-cols-4">
        {ids.map((id) => {
          const p = PLANS[id];
          const isCurrent = current === id;
          return (
            <section
              key={id}
              aria-label={p.name}
              className={cx(
                "surface relative flex flex-col rounded-card p-6 max-sm:p-5 md:p-7 transition-[box-shadow,transform] duration-200",
                shown !== id && "max-md:hidden",
                isCurrent ? "outline-2 outline-offset-0 outline-brand [outline-style:solid]" : "hover:-translate-y-0.5",
                highlight === id && !isCurrent && "ring-2 ring-ink ring-offset-4 ring-offset-canvas",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[15px] font-medium text-muted">{p.name}</h3>
                {isCurrent && <Badge variant="solid">Your plan</Badge>}
              </div>
              <p className="tabular mt-3 flex items-baseline gap-1.5">
                <span className="font-display text-[38px] font-semibold leading-none tracking-[-0.03em]">{p.priceLabel}</span>
                {id !== "free" && <span className="whitespace-nowrap text-[13px] text-muted">/ 30 days</span>}
              </p>
              <ul className="mt-6 flex-1 space-y-3 border-t border-line pt-5 text-[14px] leading-snug">
                {planPoints(p).map((t) => (
                  <li key={t} className="flex gap-2.5">
                    <Check />
                    {t}
                  </li>
                ))}
              </ul>
              {id === "free" ? (
                <p className="mt-6 text-[13px] text-muted">Given once at sign-up.</p>
              ) : forGood ? null : (
                <Button tone={isCurrent ? "outline" : "solid"} className="mt-7 h-11 w-full" disabled={busy !== null} onClick={() => buy(id)}>
                  {busy === id ? "Opening checkout…" : isCurrent ? "Buy 30 more days" : `Get ${p.name}`}
                </Button>
              )}
            </section>
          );
        })}
      </div>
      <p className="mt-5 text-[13px] text-muted">Emails are sent from your own Gmail. Paid credits reset every 30 days.</p>
      <Panel className="mt-5" title="What counts as what">
        <CreditUnitsTable />
      </Panel>
      <Panel tone="soft" className="mt-5" title="Free on every plan">
        <ul className="grid gap-x-8 gap-y-2.5 text-[14px] sm:grid-cols-2">
          {PLAN_INCLUDES.map((t) => (
            <li key={t} className="flex gap-2.5">
              <Check muted />
              {t}
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

function Check({ muted }: { muted?: boolean }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden className={cx("mt-px size-[18px] shrink-0", muted ? "text-muted" : "text-brand")}>
      <circle cx="10" cy="10" r="9" fill="currentColor" opacity="0.12" />
      <path d="m6.5 10.2 2.3 2.3 4.7-4.9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
