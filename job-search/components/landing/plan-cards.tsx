import Link from "next/link";
import { cx } from "@/components/ui";
import { METER_LABEL, PASS_DAYS, PLANS, type PlanId, type PlanSpec } from "@/lib/billing/plans";

const ORDER: PlanId[] = ["free", "student", "pro", "power"];

const points = ({ limits, savedCompanies }: PlanSpec) => [
  `${limits.site} ${METER_LABEL.site.many}`,
  `${limits.draft} ${METER_LABEL.draft.many}`,
  `${limits.resume_scan} ${METER_LABEL.resume_scan.many}`,
  `${limits.email} emails a day`,
  savedCompanies === null ? "Unlimited companies" : `Save ${savedCompanies} companies`,
];

export function PlanCards({ heading: PlanName = "h3" }: { heading?: "h2" | "h3" }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {ORDER.map((id) => {
        const plan = PLANS[id];
        const featured = id === "pro";
        return (
          <article key={id} className={cx("reveal rounded-[22px] bg-sheet p-6 lg:p-7", featured ? "shadow-[inset_0_0_0_2px_var(--color-brand)]" : "shadow-[inset_0_0_0_1px_var(--color-line)]")}>
            <PlanName className="text-[18px] font-medium">{plan.name}</PlanName>
            <p className="hero-type tabular mt-3.5 text-[44px]">{plan.priceLabel}</p>
            <p className="mt-1 text-[15px] text-muted">{id === "free" ? "One time" : `For ${PASS_DAYS} days`}</p>
            <Link
              href={id === "free" ? "/sign-up" : `/sign-up?plan=${id}`}
              className={cx(
                "mt-6 flex h-12 items-center justify-center rounded-xl text-[16px] font-medium transition-[background-color,transform] duration-150 active:scale-[0.98]",
                featured ? "bg-brand text-on-brand hover:bg-brand-soft" : "shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-paper",
              )}
            >
              {id === "free" ? "Start free" : `Get ${plan.name}`}
            </Link>
            <ul className="mt-6 space-y-3 text-[16px] leading-snug text-ink-soft">
              {points(plan).map((p) => (
                <li key={p} className="flex gap-2.5">
                  <svg viewBox="0 0 24 24" className="mt-0.5 size-[18px] shrink-0 text-brand" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
                  {p}
                </li>
              ))}
            </ul>
          </article>
        );
      })}
    </div>
  );
}
