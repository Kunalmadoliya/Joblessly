"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { fitsRoles, readBrief } from "@/lib/company-brief";
import { useProfile } from "@/lib/client/queries";
import { EASE_OUT, SPRING } from "./motion";
import { Button, cx } from "./ui";

type Props = {
  company: Parameters<typeof readBrief>[0] & { name: string };
  role: string | null;
  onRole: (role: string | null) => void;
  /** Opens the composer. Null when there is no address to write to yet. */
  onWrite: (() => void) | null;
  composing: boolean;
};

const grow = { initial: { opacity: 0, height: 0 }, animate: { opacity: 1, height: "auto" }, exit: { opacity: 0, height: 0 }, transition: { duration: 0.26, ease: EASE_OUT } };

export function CompanyAbout({ company, role, onRole, onWrite, composing }: Props) {
  const { lead, rest, tags, size, roles } = readBrief(company);
  const [open, setOpen] = useState(false);
  const wanted = useProfile().data?.targetRoles ?? "";
  const fits = new Set(roles.filter((r) => fitsRoles(r, wanted)));
  const ordered = [...roles].sort((a, b) => Number(fits.has(b)) - Number(fits.has(a)));

  return (
    <>
      <p className="max-w-[56ch] text-[19px] max-sm:text-[17px] font-medium leading-[1.5] tracking-[-0.01em] text-pretty">{lead}</p>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div {...grow} className="overflow-hidden">
            <p className="max-w-[68ch] pt-3 text-[15px] leading-relaxed text-ink-soft">{rest}</p>
          </motion.div>
        )}
      </AnimatePresence>
      {rest && (
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-2 inline-flex items-center gap-1 text-[14px] font-medium text-brand hover:underline underline-offset-4">
          {open ? "Show less" : "Read more"}
          <svg viewBox="0 0 16 16" className={cx("size-3.5 transition-transform duration-200", open && "rotate-180")} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m4 6 4 4 4-4" /></svg>
        </button>
      )}

      {(tags.length > 0 || size) && (
        <ul aria-label="Industry and size" className="mt-4 flex flex-wrap gap-2 text-[13px] font-medium">
          {tags.map((t) => <li key={t} className="rounded-lg bg-brand-tint px-2.5 py-1 text-brand-soft">{t}</li>)}
          {size && <li className="rounded-lg bg-paper px-2.5 py-1 text-ink-soft">{size}</li>}
        </ul>
      )}

      {roles.length > 0 && (
        <div className="mt-6 border-t border-line pt-5">
          <h3 id="roles" className="text-[15px] font-semibold">Likely hiring</h3>
          <p className="mt-0.5 text-[14px] text-muted">Pick the job you want. Your email will be about it.</p>
          <div role="group" aria-labelledby="roles" className="mt-3.5 flex flex-wrap gap-2">
            {ordered.map((r, i) => {
              const on = r === role;
              return (
                <motion.button
                  key={r}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onRole(on ? null : r)}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28, ease: EASE_OUT, delay: i * 0.035 }}
                  whileTap={{ scale: 0.95 }}
                  className={cx("inline-flex min-h-10 items-center gap-2 rounded-xl px-3.5 py-2 text-left text-[14px] font-medium transition-[background-color,color,box-shadow] duration-150", on ? "bg-brand text-on-brand" : "bg-paper text-ink hover:bg-brand-tint hover:text-brand-soft")}
                >
                  <AnimatePresence initial={false}>
                    {on && (
                      <motion.svg key="tick" initial={{ scale: 0, width: 0 }} animate={{ scale: 1, width: 14 }} exit={{ scale: 0, width: 0 }} transition={SPRING} viewBox="0 0 16 16" className="h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m3 8.5 3.2 3.2L13 5" /></motion.svg>
                    )}
                  </AnimatePresence>
                  {r}
                  {fits.has(r) && <span className={cx("rounded-md px-1.5 py-0.5 text-[12px]", on ? "bg-on-brand/20" : "bg-brand-tint text-brand-soft")}>Fits you</span>}
                </motion.button>
              );
            })}
          </div>
          <AnimatePresence initial={false}>
            {role && (
              <motion.div {...grow} className="overflow-hidden">
                <div role="status" className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-xl bg-brand-tint py-3 pl-4 pr-3">
                  <p className="min-w-0 text-[14px] text-ink-soft">
                    <span className="block text-[15px] font-medium text-ink">{role}</span>
                    {composing ? "Your email below will be about this job." : onWrite ? `Tell ${company.name} you want this job.` : "No email address yet. Search the web below to find one."}
                  </p>
                  {onWrite && !composing && <Button onClick={onWrite}>Write email</Button>}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </>
  );
}
