"use client";

import { useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { api } from "@/lib/client/api";
import { runAndWait } from "@/lib/client/runs";
import { jobRowKey, keys, useCallbackAction, useCallbacks, useFeed, useGmail, useInbox, useJobs, usePipeline, usePrefetchCompany, useProfile, useSearch, useUsage } from "@/lib/client/queries";
import { useUser } from "@/lib/client/user";
import { INBOX_ACCESS } from "@/lib/gmail-scopes";
import { searchProblem } from "@/lib/email-fields";
import { clock, contactCount, formatPhone, shortDate, timeAgo, timeUntil } from "./format";
import { creditsNote } from "./billing";
import { GoogleLinks } from "./google-links";
import { CreditMeter, EASE_OUT } from "./motion";
import { notifyError } from "./notify";
import { AnchorButton, Badge, Button, ButtonLink, ChipLink, FieldError, Panel, STATUS_UI, TextLink, cx } from "./ui";

export function Today() {
  return (
    <div>
      <Greeting />
      <ResumeFirst />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 max-sm:gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0 [&>*]:h-full"><SearchPanel /></div>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 max-sm:gap-4 md:grid-cols-2 xl:grid-cols-1 xl:grid-rows-[auto_1fr] [&>*]:min-w-0">
          <BoardStrip />
          <CallsPanel />
        </div>
      </div>
      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 max-sm:mt-4 max-sm:gap-4 md:grid-cols-2 [&>*]:min-w-0">
        <NextUpPanel />
        <CreditsPanel />
      </div>
    </div>
  );
}

function Greeting() {
  const name = useUser().name.trim().split(/\s+/)[0];
  const hour = useSyncExternalStore(() => () => undefined, () => new Date().getHours(), () => 12);
  const part = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const today = useSyncExternalStore(() => () => undefined, () => new Date().toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "long" }), () => "");
  return (
    <header className="mb-7 max-sm:mb-5 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-[28px] max-sm:text-[25px] font-medium leading-tight tracking-[-0.03em]">
          {part}{name ? `, ${name}` : ""}
        </h1>
        <p className="mt-1 text-[14px] text-muted">Find a company, then call or email.</p>
      </div>
      {today && (
        <span className="chip hidden h-10 items-center gap-2 rounded-[10px] px-4 text-[13px] font-medium sm:inline-flex">
          <svg viewBox="0 0 24 24" className="size-4 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
            <rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" />
          </svg>
          {today}
        </span>
      )}
    </header>
  );
}

/** AI writes every email from the resume, so it is the first thing to do. Gone once there is one. */
function ResumeFirst() {
  const profile = useProfile().data;
  if (!profile || profile.resumeText.trim()) return null;
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-card bg-brand-tint px-5 py-4 md:px-6">
      <div className="min-w-0">
        <p className="text-[15px] font-medium">Start with your resume</p>
        <p className="mt-0.5 text-[14px] text-ink-soft">AI reads it once, then writes your emails from your real work.</p>
      </div>
      <ButtonLink href="/app/settings">Upload resume</ButtonLink>
    </div>
  );
}

function EmptyState({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="tile flex flex-1 flex-col items-center justify-center gap-3 rounded-xl px-5 py-8 text-center">
      <span aria-hidden className="chip grid size-11 place-items-center rounded-[10px] text-muted">
        <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{icon}</svg>
      </span>
      <p className="max-w-[28ch] text-[13.5px] text-muted">{children}</p>
    </div>
  );
}

const prettyQuery = (q: string) => q.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/+$/, "");

const JOB_LABEL: Record<string, string> = {
  queued: "Waiting",
  resolving: "Finding site",
  crawling: "Reading site",
  enriching: "Almost done",
  done: "Ready",
  failed: "Not found",
};

const STEPS = [
  ["Search a company", "Get its phone numbers and HR emails."],
  ["Call or email", "Call, or send an AI-drafted email from Gmail."],
  ["Keep track", "Your board reminds you when to follow up."],
] as const;

const SHOWN = 4;
const CALLS_SHOWN = 3;

/** Ready to type on a computer. On a phone it would open the keyboard over the page. */
const focusWithKeyboard = (el: HTMLInputElement | null) => {
  if (el && matchMedia("(hover: hover) and (pointer: fine)").matches) el.focus({ preventScroll: true });
};

function SearchPanel() {
  const search = useSearch();
  const jobs = useJobs();
  const feed = useFeed();
  const params = useSearchParams();

  const lastMessage = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of feed.data ?? []) if (e.type === "crawl.progress" && !m.has(e.jobId)) m.set(e.jobId, e.message);
    return m;
  }, [feed.data]);

  const form = useForm({
    defaultValues: { query: params.get("q") ?? "" },
    validators: {
      onSubmit: ({ value }) => {
        const message = searchProblem(value.query);
        return message ? { fields: { query: { message } } } : undefined;
      },
    },
    onSubmit: async ({ value, formApi }) => {
      const query = value.query.trim();
      formApi.reset({ query: "" });
      try {
        await search.mutateAsync(query);
      } catch {
        formApi.setFieldValue("query", query);
      }
    },
  });

  const companies = usePipeline().data?.length ?? 0;
  const prefetch = usePrefetchCompany();
  const all = jobs.data ?? [];
  const list = all.slice(0, SHOWN);
  const stillRunning = all.slice(SHOWN).filter((j) => !["done", "failed"].includes(j.status)).length;

  const row = (j: (typeof all)[number]) => {
    const busy = !["done", "failed"].includes(j.status);
    return (
      <motion.li
        key={jobRowKey(j.id)}
        layout="position"
        initial={{ opacity: 0, y: -12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.32, ease: EASE_OUT }}
        onPointerEnter={() => j.companyId && j.status === "done" && prefetch(j.companyId)}
        className={cx("tile relative rounded-xl px-4 py-3.5 max-sm:px-3 max-sm:py-3", j.status !== "failed" && "tile-hover")}
      >
        <div className="flex items-center gap-3.5 max-sm:gap-3">
          <span aria-hidden className={cx("gloss grid size-10 shrink-0 place-items-center rounded-full text-[15px] font-semibold uppercase", j.status === "failed" ? "gloss-slate" : "gloss-sky")}>
            {prettyQuery(j.query)[0] ?? "?"}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-medium">
              {j.companyId && j.status === "done" ? (
                // On phones the whole row opens the company, so there is no Open button to squeeze the name.
                <Link href={`/app/companies/${j.companyId}`} className="max-sm:after:absolute max-sm:after:inset-0 max-sm:after:rounded-xl sm:pointer-events-none">{prettyQuery(j.query)}</Link>
              ) : (
                prettyQuery(j.query)
              )}
            </p>
            <p className={cx("text-[13px] text-muted", j.status !== "failed" && "truncate")}>
              {j.status === "failed"
                ? "We couldn't find this site. Try the exact web address."
                : busy
                  ? (lastMessage.get(j.id) ?? "Starting…")
                  : <>{j.role ? `${j.role}. ` : ""}{contactCount(j)}<span className="max-sm:hidden">, searched {timeAgo(j.createdAt)}</span></>}
            </p>
          </div>
          {j.companyId && j.status === "done" ? (
            <div className="relative z-10 flex shrink-0 justify-end gap-2">
              {j.role && j.emails > 0 && (
                <ButtonLink size="sm" href={`/app/companies/${j.companyId}?${new URLSearchParams({ write: "1", role: j.role })}`} aria-label={`Write email to ${prettyQuery(j.query)}`}><span className="max-sm:hidden">Write email</span><span className="sm:hidden">Email</span></ButtonLink>
              )}
              {j.phone && !(j.role && j.emails > 0) && (
                <AnchorButton size="sm" href={`tel:${j.phone}`} aria-label={`Call ${formatPhone(j.phone)}`}>
                  Call
                </AnchorButton>
              )}
              <ButtonLink size="sm" tone="outline" href={`/app/companies/${j.companyId}`} className="max-sm:hidden">Open</ButtonLink>
            </div>
          ) : (
            <Badge variant="soft" className={cx("shrink-0", busy && "animate-pulse motion-reduce:animate-none")}>
              {JOB_LABEL[j.status]}
            </Badge>
          )}
        </div>
        {j.status === "failed" && <GoogleLinks company={prettyQuery(j.query)} className="mt-3 sm:pl-[54px]" />}
      </motion.li>
    );
  };

  return (
    <Panel title="Search a company" description="We find its phone numbers and HR emails.">
      <div>
        <form
          className="well flex items-center gap-2 rounded-[10px] p-1.5 pl-5 max-sm:pl-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void form.handleSubmit();
          }}
        >
          <form.Field name="query">
            {(f) => (
              <>
                <label htmlFor="q" className="sr-only">Company name or website</label>
                <input id="q" ref={focusWithKeyboard} enterKeyHint="search" autoCapitalize="none" className="h-11 min-w-0 flex-1 bg-transparent text-ellipsis text-[15px] outline-none placeholder:text-muted/80" placeholder="Company or website, like zomato.com" value={f.state.value} onChange={(e) => f.handleChange(e.target.value)} />
              </>
            )}
          </form.Field>
          <form.Subscribe selector={(s) => s.isSubmitting}>
            {(busy) => (
              <Button type="submit" className="h-11 px-5 sm:px-6" disabled={busy}>
                {busy ? "Searching…" : <><span className="sm:hidden">Search</span><span className="hidden sm:inline">Find contacts</span></>}
              </Button>
            )}
          </form.Subscribe>
        </form>
        <form.Subscribe selector={(s) => s.fieldMeta.query?.errors?.[0]}>
          {(err) => <FieldError>{(err as { message?: string } | undefined)?.message}</FieldError>}
        </form.Subscribe>
        <Import />

        {jobs.data && list.length === 0 && (
          <ol className="mt-6 hidden gap-3 sm:grid sm:grid-cols-3">
            {STEPS.map(([t, d], i) => (
              <li key={t} className="tile flex gap-3 rounded-xl p-4">
                <span className={cx("gloss tabular grid size-7 shrink-0 place-items-center rounded-full text-[12px] font-semibold", ["gloss-sky", "gloss-violet", "gloss-mint"][i])}>{i + 1}</span>
                <div>
                  <p className="text-[14px] font-medium">{t}</p>
                  <p className="mt-0.5 text-[13px] leading-snug text-muted">{d}</p>
                </div>
              </li>
            ))}
          </ol>
        )}

        {list.length > 0 && (
          <>
            <h2 className="mt-6 text-[13px] font-medium text-muted">Recent searches</h2>
            <ul className="mt-3 space-y-2.5">
              <AnimatePresence initial={false}>{list.map(row)}</AnimatePresence>
            </ul>
            {stillRunning > 0 && <p className="mt-3 text-[13px] text-muted" role="status">{stillRunning} more {stillRunning === 1 ? "search is" : "searches are"} running.</p>}
            {companies > 0 && (
              <ButtonLink href="/app/companies" tone="outline" className="mt-3 w-full !h-11 !text-brand">
                {companies === 1 ? "See your company" : `See all ${companies} companies`}
                <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
              </ButtonLink>
            )}
          </>
        )}
      </div>
    </Panel>
  );
}

type ImportReport = { added: number; queued: number; skipped: { row: number; reason: string }[] };

function Import() {
  const qc = useQueryClient();
  const rows = useUsage().data?.importRows ?? 10;
  const [state, setState] = useState<{ busy: boolean; report?: ImportReport }>({ busy: false });
  const input = useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    setState({ busy: true });
    const body = new FormData();
    body.set("file", file);
    try {
      const report = await runAndWait<ImportReport>(() => api<{ runId: string }>("/api/v1/imports", { method: "POST", body }));
      setState({ busy: false, report });
      qc.invalidateQueries({ queryKey: keys.pipeline });
      qc.invalidateQueries({ queryKey: keys.jobs });
      qc.invalidateQueries({ queryKey: keys.usage });
    } catch (e) {
      setState({ busy: false });
      notifyError(e);
    }
  }

  return (
    <div className="mt-3 text-[13px] text-muted">
      <input ref={input} type="file" accept=".xlsx,.csv" className="sr-only" id="import-file" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      Have a list?{" "}
      <button className="font-medium text-brand underline decoration-transparent underline-offset-4 hover:decoration-current disabled:opacity-60" disabled={state.busy} onClick={() => input.current?.click()}>
        {state.busy ? "Importing…" : "Import a spreadsheet"}
      </button>{" "}
      <span className="text-muted/80">(.xlsx or .csv, up to {rows} rows)</span>
      {state.report && (
        <p className="mt-2 text-ink" role="status">
          Added {state.report.added}. Searching {state.report.queued} now.
          {state.report.skipped.length > 0 && <span className="block text-muted">Skipped {state.report.skipped.length}: {state.report.skipped.slice(0, 3).map((s) => `row ${s.row} (${s.reason})`).join(", ")}</span>}
        </p>
      )}
    </div>
  );
}

function CallsPanel() {
  const { data } = useCallbacks();
  const act = useCallbackAction();
  const permission = useSyncExternalStore(
    () => () => undefined,
    () => (typeof Notification === "undefined" ? "denied" : Notification.permission),
    () => "denied",
  );
  const [asked, setAsked] = useState(false);
  const [all, setAll] = useState(false);
  const count = data?.length ?? 0;
  return (
    <Panel
      className="flex flex-col"
      title="Calls to make"
      aside={count > 0 ? <Badge variant="soft" className="tabular h-8 px-3.5">{count} waiting</Badge> : null}
    >
      {count === 0 ? (
        <EmptyState icon={<path d="M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />}>
          No calls waiting. Missed calls come back here.
        </EmptyState>
      ) : (
        <ul className="space-y-2.5">
          <AnimatePresence initial={false}>
            {data!.slice(0, all ? undefined : CALLS_SHOWN).map((c) => {
              const due = new Date(c.dueAt) <= new Date();
              return (
                <motion.li key={c.id} layout="position" exit={{ opacity: 0, x: 12 }} transition={{ duration: 0.22, ease: EASE_OUT }} className={cx("flex items-center gap-3 rounded-xl p-4 max-sm:p-3", due ? "gloss gloss-sun" : "tile")}>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <Link href={`/app/companies/${c.company.id}`} className="truncate font-medium hover:underline">{c.company.name}</Link>
                      {due && <span className="tag max-lg:hidden inline-flex h-5 shrink-0 items-center gap-1 rounded-full px-2 text-[11px] font-medium"><span aria-hidden className="ping size-1.5 rounded-full bg-current" />Due now</span>}
                    </div>
                    <p className={cx("tabular truncate text-[13px]", due ? "opacity-75" : "text-muted")}>
                      {due && <span className="lg:hidden">Due now. </span>}
                      {due ? `Attempt ${c.attempt + 1}` : `${timeUntil(c.dueAt)}, at ${clock(c.dueAt)}. Attempt ${c.attempt + 1}.`}
                    </p>
                  </div>
                  {c.phone ? (
                    <AnchorButton size="sm" href={`tel:${c.phone}`} tone={due ? "solid" : "outline"} onClick={() => act.mutate({ id: c.id, action: "done" })}>
                      <span>Call<span className="max-lg:sr-only"> {formatPhone(c.phone)}</span></span>
                    </AnchorButton>
                  ) : (
                    <Button size="sm" tone="outline" onClick={() => act.mutate({ id: c.id, action: "done" })}>Mark done</Button>
                  )}
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
      {count > CALLS_SHOWN && <button className="mt-3 text-left text-[13px] font-medium text-brand hover:underline max-lg:py-2" onClick={() => setAll((a) => !a)}>{all ? "Show fewer" : `Show all ${count}`}</button>}
      {permission === "default" && !asked && (
        <button
          className="mt-4 text-left text-[13px] font-medium text-muted underline decoration-line-strong underline-offset-4 hover:text-ink"
          onClick={async () => {
            await Notification.requestPermission();
            setAsked(true);
          }}
        >
          Turn on call reminders
        </button>
      )}
    </Panel>
  );
}

function CreditsPanel() {
  const { data: u } = useUsage();
  const empty = u ? [u.meters.site, u.meters.draft].some((m) => m.used >= m.limit) : false;
  return (
    <Panel title="Credits" aside={u && <Badge variant="soft" className="h-8 px-3.5 capitalize">{u.plan} plan</Badge>}>
      {u ? (
        <div className="space-y-4">
          <CreditMeter compact meter="site" {...u.meters.site} />
          <CreditMeter compact meter="draft" {...u.meters.draft} />
          <CreditMeter compact meter="resume_scan" {...u.meters.resume_scan} />
          <CreditMeter compact meter="email" {...u.meters.email} />
        </div>
      ) : (
        <div className="tile h-36 animate-pulse rounded-xl motion-reduce:animate-none" />
      )}
      {u && (
        <p className="tile mt-5 rounded-xl px-4 py-3 text-[13px] text-muted">
          {creditsNote(u)}{" "}
          {u.window !== "month" && (
            <TextLink href="/app/billing" className={cx(empty && "text-brand")}>
              {empty ? "Get more" : "See plans"}
            </TextLink>
          )}
        </p>
      )}
    </Panel>
  );
}

function NextUpPanel() {
  const pipeline = usePipeline();
  const gmail = useGmail();
  const replies = useInbox("replies");
  const followUps = (pipeline.data ?? [])
    .filter((r) => r.status === "awaiting" && r.nextFollowUpAt)
    .sort((a, b) => a.nextFollowUpAt!.localeCompare(b.nextFollowUpAt!))
    .slice(0, 3);
  const n = replies.data?.length ?? 0;

  return (
    <Panel title="Follow up" className="flex flex-col">
      {followUps.length === 0 ? (
        <EmptyState icon={<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>}>Nothing to follow up yet.</EmptyState>
      ) : (
        <ul className="space-y-2.5 text-[14px]">
          {followUps.map((r) => {
            const overdue = new Date(r.nextFollowUpAt!) < new Date();
            return (
              <li key={r.id}>
                <Link href={`/app/companies/${r.company.id}`} className="tile flex items-center gap-3 rounded-xl px-3.5 py-3">
                  <span aria-hidden className="gloss gloss-violet grid size-8 shrink-0 place-items-center rounded-full text-[13px] font-semibold uppercase">{r.company.name[0]}</span>
                  <span className="min-w-0 flex-1 truncate font-medium">{r.company.name}</span>
                  <span className={cx("tabular inline-flex h-7 shrink-0 items-center rounded-[10px] px-3 text-[12px] font-medium", overdue ? "gloss gloss-sky" : "chip text-muted")}>{overdue ? "Today" : shortDate(r.nextFollowUpAt!)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-4 pt-1 text-[13px]">
        {!INBOX_ACCESS ? (
          gmail.data?.canSend === false ? (
            <p className="text-muted"><TextLink href="/app/emails">Connect Gmail</TextLink> to send emails from your own address.</p>
          ) : (
            <TextLink href="/app/emails">See your emails</TextLink>
          )
        ) : gmail.data && !gmail.data.inboxSyncEnabled ? (
          <p className="text-muted">
            <TextLink href="/app/emails">Connect Gmail</TextLink> to see company replies here.
          </p>
        ) : (
          <TextLink href="/app/emails">
            {n === 0 ? "No company replies yet" : `${n} ${n === 1 ? "reply" : "replies"} from companies`}
          </TextLink>
        )}
      </div>
    </Panel>
  );
}

const COLS = ["to_call", "called", "awaiting", "selected", "rejected"] as const;

function BoardStrip() {
  const { data } = usePipeline();
  const total = data?.length ?? 0;
  return (
    <Panel title="Your companies" aside={<ChipLink href="/app/board">Board</ChipLink>}>
      <ul className="space-y-2">
        {COLS.map((s) => {
          const n = data?.filter((r) => r.status === s).length ?? 0;
          return (
            <li key={s}>
              <Link href="/app/board" className="group flex items-center gap-3 rounded-[12px] py-1 text-[14px]">
                <span aria-hidden className={cx("gloss size-2.5 shrink-0 rounded-full", STATUS_UI[s].gloss)} />
                <span className="w-[72px] shrink-0 text-muted transition-colors group-hover:text-ink">{STATUS_UI[s].label}</span>
                <span className="well h-2.5 flex-1 overflow-hidden rounded-full">
                  <motion.span
                    className={cx("gloss block h-full rounded-full", STATUS_UI[s].gloss)}
                    initial={{ width: 0 }}
                    animate={{ width: total ? `${(n / total) * 100}%` : 0 }}
                    transition={{ duration: 0.7, ease: EASE_OUT }}
                  />
                </span>
                <span className="tabular w-6 shrink-0 text-right font-medium">{n}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
