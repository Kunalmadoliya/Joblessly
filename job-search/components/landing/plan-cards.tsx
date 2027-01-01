"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { cx } from "@/components/ui";
import { LIVE_FEATURES, METER_LABEL, PASS_DAYS, PLANS, type PlanSpec } from "@/lib/billing/plans";

const mainPlans = [PLANS.free, PLANS.pro, PLANS.power];
const student = PLANS.student;

function PlanLimits({ plan }: { plan: PlanSpec }) {
  const { limits, savedCompanies } = plan;
  const rows = [
    [METER_LABEL.site.title, limits.site],
    [METER_LABEL.draft.title, limits.draft],
    [METER_LABEL.resume_scan.title, limits.resume_scan],
    ["Emails per day", limits.email],
    ["Saved companies", savedCompanies ?? "Unlimited"],
    ...(LIVE_FEATURES.has("autopilot") ? [["Job Alert Autopilot", plan.autopilotJobs > 0 ? "Yes" : "No"]] : []),
  ];

  return (
    <dl className="space-y-3 border-t border-line pt-5 text-[15px]">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-2">
          <dt className="text-ink-soft">{label}</dt>
          <dd className="tabular font-semibold text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const button = "flex min-h-12 items-center justify-center rounded-xl px-5 font-medium transition-colors duration-150 motion-reduce:transition-none";
const secondary = "border border-line-strong bg-sheet text-ink hover:bg-paper";

export function PlanCards({ heading: PlanName = "h3" }: { heading?: "h2" | "h3" }) {
  const [selected, setSelected] = useState(PLANS.pro.id);
  const [expanded, setExpanded] = useState(false);
  const selectorId = useId();
  const limitsId = useId();

  return (
    <div className="mx-auto max-w-5xl">
      <fieldset className="relative isolate mb-7 grid grid-cols-3 gap-1 rounded-2xl bg-paper p-1 md:hidden">
        <legend className="sr-only">Choose a plan to view</legend>
        {/* Plain CSS here and below: this is the only animation on the public pages, and a library for it costs 48 KB. */}
        <span
          aria-hidden
          className="absolute inset-y-1 left-1 -z-10 w-[calc((100%-1rem)/3)] rounded-xl bg-sheet shadow-sm transition-transform duration-300 ease-[var(--ease-out)] motion-reduce:transition-none"
          style={{ transform: `translateX(calc(${mainPlans.findIndex((p) => p.id === selected)} * (100% + 0.25rem)))` }}
        />
        {mainPlans.map((plan) => (
          <label
            key={plan.id}
            className="relative cursor-pointer rounded-xl py-2 text-center text-sm text-muted transition-colors has-checked:text-ink has-focus-visible:outline-2 has-focus-visible:outline-brand motion-reduce:transition-none"
          >
            <input
              type="radio"
              name={selectorId}
              value={plan.id}
              checked={selected === plan.id}
              onChange={() => setSelected(plan.id)}
              className="sr-only"
            />
            {plan.name}
            <span className="block text-base font-semibold">{plan.priceLabel}</span>
          </label>
        ))}
      </fieldset>

      <div className="grid gap-4 md:grid-cols-[1fr_1.08fr_1fr]">
        {mainPlans.map((plan) => {
          const { id } = plan;
          const featured = id === "pro";
          return (
            <article
              key={id}
              className={cx(
                "flex flex-col gap-5 rounded-[22px] bg-sheet p-5 lg:p-7",
                "max-md:col-start-1 max-md:row-start-1 max-md:transition-[opacity,visibility] max-md:duration-200 motion-reduce:transition-none",
                selected !== id && "max-md:invisible max-md:pointer-events-none max-md:opacity-0",
                featured ? "relative border-2 border-brand-soft md:py-7 lg:py-9" : "border border-line md:my-3",
              )}
            >
              {featured && (
                <span className="absolute -top-px left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-soft px-3 py-1 text-xs font-medium text-on-brand">
                  Recommended
                </span>
              )}
              <div>
                <PlanName className={cx("text-xl font-semibold", featured && "md:text-2xl")}>{plan.name}</PlanName>
                <p className={cx("hero-type tabular mt-3 text-[42px] leading-tight", featured && "md:mt-1.5 md:text-[48px]")}>{plan.priceLabel}</p>
                <p className="mt-1 text-sm text-muted">
                  {id === "free" ? "One-time credits" : `${PASS_DAYS} days · No auto-renewal`}
                </p>
              </div>
              <PlanLimits plan={plan} />
              <Link
                href={id === "free" ? "/sign-up" : `/sign-up?plan=${id}`}
                className={cx(button, "mt-auto", featured ? "bg-brand text-on-brand hover:bg-brand-soft" : secondary)}
              >
                {id === "free" ? "Start free" : `Get ${plan.name}`}
              </Link>
            </article>
          );
        })}
      </div>

      <article className="mt-4 flex flex-col gap-4 rounded-[22px] bg-brand-tint p-5 md:flex-row md:items-start md:justify-between lg:px-7">
        <div className="flex gap-3 md:flex-1">
          <svg className="mt-0.5 size-6 shrink-0 text-brand" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
            <path d="m2 9 10-5 10 5-10 5L2 9Zm4 2v6q6 5 12 0v-6m4-2v7" />
          </svg>
          <div className="flex-1">
            <PlanName className="text-lg font-semibold">Are you a student?</PlanName>
            <p className="mt-1 text-[15px] text-ink-soft">
              Get the Student pass for <strong className="font-semibold text-ink">{student.priceLabel}</strong> for {PASS_DAYS} days. No auto-renewal.
            </p>
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={limitsId}
              onClick={() => setExpanded(!expanded)}
              className="mt-2 flex cursor-pointer items-center gap-1.5 py-1 max-md:-mb-2 max-md:mt-0 max-md:py-3 text-sm font-medium"
            >
              What’s included
              <svg className={cx("size-4 transition-transform duration-200 motion-reduce:transition-none", expanded && "rotate-180")} viewBox="0 0 16 16" fill="none" aria-hidden>
                <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <div
              id={limitsId}
              aria-hidden={!expanded}
              className={cx(
                "grid max-w-sm transition-[grid-template-rows,opacity] duration-300 ease-[var(--ease-out)] motion-reduce:transition-none",
                expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr] opacity-0",
              )}
            >
              <div className="min-h-0 overflow-hidden">
                <div className="pt-3"><PlanLimits plan={student} /></div>
              </div>
            </div>
          </div>
        </div>
        <Link href="/sign-up?plan=student" className={cx(button, secondary, "md:mt-3")}>Get Student</Link>
      </article>
    </div>
  );
}
