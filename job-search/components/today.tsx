"use client";

import { useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { api, ApiError } from "@/lib/client/api";
import { runAndWait } from "@/lib/client/runs";
import { keys, useCallbackAction, useCallbacks, useFeed, useGmail, useInbox, useJobs, usePipeline, useSearch, useUsage } from "@/lib/client/queries";
import { searchInput } from "@/lib/validators";
import { clock, formatPhone, shortDate, timeAgo, timeUntil } from "./format";
import { creditsNote } from "./billing";
import { GoogleLinks } from "./google-links";
import { CreditMeter, EASE_OUT } from "./motion";
import { AnchorButton, Badge, Button, ButtonLink, Empty, FieldError, Panel, STATUS_UI, TextLink, cx } from "./ui";

export function Today() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-3">
      <SearchPanel />
      <CallsPanel />
      <div className="flex min-w-0 flex-col gap-4">
        <CreditsPanel />
        <NextUpPanel />
      </div>
      <BoardStrip />
    </div>
  );
}

const JOB_LABEL: Record<string, string> = {
  queued: "Waiting",
  resolving: "Finding site",
  crawling: "Reading site",
  enriching: "Almost done",
  done: "Ready",
  failed: "Not found",
};

const STEPS = [
  ["Search a company", "We read its website and the web for phone numbers and HR emails."],
  ["Call or email", "Ring the number, or send an email AI drafts for you, from your own Gmail."],
  ["Keep track", "Every company lands on your board, and we remind you when to follow up."],
] as const;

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
    validators: { onSubmit: searchInput },
    onSubmit: async ({ value, formApi }) => {
      try {
        await search.mutateAsync(value.query.trim());
        formApi.reset({ query: "" });
      } catch {}
    },
  });

  const list = jobs.data?.slice(0, 6) ?? [];

  return (
    <Panel className="px-6 py-9 md:px-10 md:py-12 lg:col-span-3">
      <div className="mx-auto max-w-3xl">
        <h1 className="display text-center text-[clamp(2rem,4.4vw,3.25rem)]">Who do you want to work for?</h1>
        <p className="mx-auto mt-3 max-w-[54ch] text-center text-[15px] text-muted">
          Type a company name or its website. We find phone numbers and HR emails, and search the web when the site lists none.
        </p>
        <form
          className="pill-field mt-7 flex items-center gap-2 rounded-full border-2 border-ink bg-sheet p-1.5 pl-5"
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
                <input id="q" autoFocus className="h-12 min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-muted" placeholder="Company or website, like zomato.com" value={f.state.value} onChange={(e) => f.handleChange(e.target.value)} />
              </>
            )}
          </form.Field>
          <form.Subscribe selector={(s) => s.isSubmitting}>
            {(busy) => (
              <Button type="submit" className="h-12 px-5 sm:px-6" disabled={busy}>
                {busy ? "Searching…" : <><span className="sm:hidden">Search</span><span className="hidden sm:inline">Find contacts</span></>}
              </Button>
            )}
          </form.Subscribe>
        </form>
        <form.Subscribe selector={(s) => s.fieldMeta.query?.errors?.[0]}>
          {(err) => <FieldError>{(err as { message?: string } | undefined)?.message ?? search.error?.message}</FieldError>}
        </form.Subscribe>
        <p className="mt-3 text-center text-[13px] text-muted">Each search uses 1 company search from your plan.</p>
        <Import />

        {jobs.data && list.length === 0 && (
          <ol className="mt-10 grid gap-3 sm:grid-cols-3">
            {STEPS.map(([t, d], i) => (
              <li key={t} className="rounded-[20px] bg-paper p-5">
                <span className="tabular flex size-7 items-center justify-center rounded-full bg-ink text-[13px] font-bold text-sheet">{i + 1}</span>
                <p className="mt-3 font-semibold">{t}</p>
                <p className="mt-1 text-[14px] text-muted">{d}</p>
              </li>
            ))}
          </ol>
        )}

        {list.length > 0 && (
          <>
            <h2 className="mt-10 text-[14px] font-semibold text-muted">Recent searches</h2>
            <ul className="mt-2 divide-y divide-line border-y border-line">
              <AnimatePresence initial={false}>
                {list.map((j) => {
                  const busy = !["done", "failed"].includes(j.status);
                  return (
                    <motion.li
                      key={j.id}
                      layout="position"
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.28, ease: EASE_OUT }}
                      className="py-4"
                    >
                      <div className="flex items-center gap-4">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[16px] font-semibold">{j.query}</p>
                          <p className={cx("text-[13px] text-muted", j.status !== "failed" && "truncate")}>
                            {j.status === "failed"
                              ? "No website found for this name. Try its website address, or search Google below."
                              : busy
                                ? (lastMessage.get(j.id) ?? "Starting…")
                                : `${j.phones} phone${j.phones === 1 ? "" : "s"}, ${j.emails} email${j.emails === 1 ? "" : "s"}, searched ${timeAgo(j.createdAt)}`}
                          </p>
                        </div>
                        {j.companyId && j.status === "done" ? (
                          <div className="flex shrink-0 flex-wrap justify-end gap-2">
                            {j.phone && <AnchorButton href={`tel:${j.phone}`}>Call {formatPhone(j.phone)}</AnchorButton>}
                            <ButtonLink tone="outline" href={`/app/companies/${j.companyId}`}>Open</ButtonLink>
                          </div>
                        ) : (
                          <Badge variant={j.status === "failed" ? "strike" : "soft"} className={cx(busy && "animate-pulse motion-reduce:animate-none")}>
                            {JOB_LABEL[j.status]}
                          </Badge>
                        )}
                      </div>
                      {j.status === "failed" && <GoogleLinks company={j.query} className="mt-3" />}
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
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
  const [state, setState] = useState<{ busy: boolean; report?: ImportReport; error?: string }>({ busy: false });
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
      setState({ busy: false, error: e instanceof ApiError ? e.message : "Upload failed. Try again." });
    }
  }

  return (
    <div className="mt-1 text-center text-[13px] text-muted">
      <input ref={input} type="file" accept=".xlsx,.csv" className="sr-only" id="import-file" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      Have a list already?{" "}
      <button className="font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink disabled:opacity-60" disabled={state.busy} onClick={() => input.current?.click()}>
        {state.busy ? "Importing…" : "Import a spreadsheet"}
      </button>{" "}
      (.xlsx or .csv with a Company column, up to {rows} rows)
      <FieldError>{state.error}</FieldError>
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
  const count = data?.length ?? 0;
  return (
    <Panel
      className="lg:col-span-2"
      title="Calls to make"
      description="Companies that didn't pick up, at the time you asked us to remind you."
      aside={count > 0 ? <span className="tabular font-semibold text-brand">{count} waiting</span> : null}
    >
      {count === 0 ? (
        <Empty className="max-w-[56ch] rounded-[16px] bg-paper px-5 py-6">
          No calls waiting. When a company doesn&rsquo;t pick up, tick &ldquo;They didn&rsquo;t pick up&rdquo; on its page and we&rsquo;ll bring it back here.
        </Empty>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          <AnimatePresence initial={false}>
            {data!.slice(0, 6).map((c) => {
              const due = new Date(c.dueAt) <= new Date();
              return (
                <motion.li key={c.id} layout="position" exit={{ opacity: 0, x: 12 }} transition={{ duration: 0.22, ease: EASE_OUT }} className="flex items-center gap-3 py-3.5">
                  <span aria-hidden className={cx("size-2 shrink-0 rounded-full", due ? "bg-brand" : "bg-line-strong")} />
                  <div className="min-w-0 flex-1">
                    <Link href={`/app/companies/${c.company.id}`} className="block truncate font-semibold hover:underline">{c.company.name}</Link>
                    <p className="tabular truncate text-[13px] text-muted">
                      {due ? "Due now" : `${timeUntil(c.dueAt)}, at ${clock(c.dueAt)}`}. Attempt {c.attempt + 1}.
                    </p>
                  </div>
                  {c.phone ? (
                    <AnchorButton href={`tel:${c.phone}`} tone={due ? "solid" : "outline"} onClick={() => act.mutate({ id: c.id, action: "done" })}>
                      Call {formatPhone(c.phone)}
                    </AnchorButton>
                  ) : (
                    <Button tone="outline" onClick={() => act.mutate({ id: c.id, action: "done" })}>Mark done</Button>
                  )}
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
      {permission === "default" && !asked && (
        <button
          className="mt-4 text-left text-[13px] font-semibold text-muted underline decoration-line-strong underline-offset-4 hover:text-ink"
          onClick={async () => {
            await Notification.requestPermission();
            setAsked(true);
          }}
        >
          Remind me even when this tab is in the background
        </button>
      )}
    </Panel>
  );
}

function CreditsPanel() {
  const { data: u } = useUsage();
  // Buying a plan adds searches and AI actions; the email limit is daily, so it doesn't count here.
  const empty = u ? [u.meters.site, u.meters.ai].some((m) => m.used >= m.limit) : false;
  return (
    <Panel title="What you have left" aside={u && <Badge variant="soft" className="capitalize">{u.plan}</Badge>}>
      {u ? (
        <div className="space-y-5">
          <CreditMeter compact meter="site" {...u.meters.site} />
          <CreditMeter compact meter="ai" {...u.meters.ai} />
          <CreditMeter compact meter="email" {...u.meters.email} />
        </div>
      ) : (
        <div className="h-48 animate-pulse rounded-[16px] bg-paper motion-reduce:animate-none" />
      )}
      {u && (
        <p className="mt-5 border-t border-line pt-4 text-[13px] text-muted">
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
    <Panel title="Follow up" description="Companies you emailed that haven't replied yet.">
      {followUps.length === 0 ? (
        <Empty>After you email a company, we tell you here when to nudge them.</Empty>
      ) : (
        <ul className="space-y-2.5 text-[14px]">
          {followUps.map((r) => {
            const overdue = new Date(r.nextFollowUpAt!) < new Date();
            return (
              <li key={r.id} className="flex justify-between gap-3">
                <Link href={`/app/companies/${r.company.id}`} className="truncate font-semibold hover:underline">{r.company.name}</Link>
                <span className={cx("tabular shrink-0", overdue ? "font-semibold text-brand" : "text-muted")}>{overdue ? "Today" : shortDate(r.nextFollowUpAt!)}</span>
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-5 border-t border-line pt-4 text-[14px]">
        {gmail.data && !gmail.data.inboxSyncEnabled ? (
          <p className="text-muted">
            <TextLink href="/app/settings#gmail">Connect Gmail</TextLink> to see company replies here.
          </p>
        ) : (
          <TextLink href="/app/inbox">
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
  return (
    <Panel className="lg:col-span-3" title="Your companies" description="Where every company you've found stands." aside={<TextLink href="/app/board">Open board</TextLink>}>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {COLS.map((s) => (
          <li key={s}>
            <Link href="/app/board" className="block rounded-[16px] bg-paper px-4 py-4 transition-colors hover:bg-line">
              <span className={cx("display tabular block text-[34px] leading-none", s === "selected" && "text-brand", s === "rejected" && "text-muted")}>
                {data?.filter((r) => r.status === s).length ?? 0}
              </span>
              <span className="mt-2 block truncate text-[13px] font-semibold text-muted">{STATUS_UI[s].label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
