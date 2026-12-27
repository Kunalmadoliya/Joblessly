import Link from "next/link";
import { cx } from "@/components/ui";
import { PLANS, planPoints, type PlanId } from "@/lib/billing/plans";

const ORDER: PlanId[] = ["free", "student", "pro", "power"];

/** `full` lists everything in a plan; without it a card carries only the three numbers people compare. */
export function PlanCards({ full = false }: { full?: boolean }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {ORDER.map((id) => {
        const plan = PLANS[id];
        const featured = id === "pro";
        const { site, draft, email } = plan.limits;
        const points = full ? planPoints(plan) : [`${site} company searches`, `${draft} AI email drafts`, `${email} emails a day`];
        return (
          <article key={id} className={cx("reveal flex flex-col rounded-[32px] p-7", featured ? "bg-brand text-on-brand" : "bg-sheet")}>
            <h3 className="text-[17px] font-semibold">{plan.name}</h3>
            <p className="hero-type tabular mt-6 text-[54px]">{plan.priceLabel}</p>
            <p className={cx("mt-1 text-[14px]", featured ? "opacity-85" : "text-muted")}>{id === "free" ? "One time" : "For 30 days"}</p>
            <ul className="mt-7 flex-1 space-y-3 text-[15px] leading-snug">
              {points.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <Link
              href={id === "free" ? "/sign-up" : `/sign-up?plan=${id}`}
              className={cx(
                "mt-8 flex h-12 items-center justify-center rounded-full text-[15px] font-semibold transition-[opacity,transform] duration-150 hover:opacity-85 active:scale-[0.97]",
                featured ? "bg-sheet text-ink" : "bg-paper",
              )}
            >
              {id === "free" ? "Start free" : `Get ${plan.name}`}
            </Link>
          </article>
        );
      })}
    </div>
  );
}
