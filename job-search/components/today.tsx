"use client";

import { useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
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
import { Badge, Button, Card, FieldError, STATUS_UI, cx } from "./ui";

export function Today() {
  return (
    <div className="stagger grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-3">
      <SearchCard />
      <CallsCard />
      <GlanceCard />
      <BoardStrip />
    </div>
  );
}

function Heading({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="text-[20px] font-semibold tracking-tight">{children}</h2>
      {aside}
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
  ["Call or email", "Ring the number, or send an AI-drafted email from your Gmail."],
  ["Keep track", "Every company lands on your board, and we remind you to follow up."],
] as const;

function SearchCard() {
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
    <Card className="p-6 md:p-10 lg:col-span-3">
      <div className="mx-auto max-w-3xl">
        <h1 className="display text-center text-[clamp(2.2rem,4.6vw,3.6rem)]">Who do you want to work for?</h1>
        <p className="mx-auto mt-3 max-w-[54ch] text-center text-[16px] text-muted">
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
                <input id="q" autoFocus className="h-12 min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-muted" placeholder="Company or website" value={f.state.value} onChange={(e) => f.handleChange(e.target.value)} />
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
        <Import />

        {jobs.data && list.length === 0 && (
          <ol className="mt-10 grid gap-3 sm:grid-cols-3">
            {STEPS.map(([t, d], i) => (
              <li key={t} className="rounded-[20px] bg-paper p-5">
                <span className="tabular flex size-8 items-center justify-center rounded-full bg-brand text-[14px] font-bold text-on-brand">{i + 1}</span>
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
              {list.map((j) => {
                const busy = !["done", "failed"].includes(j.status);
                return (
                  <li key={j.id} className="py-4">
                    <div className="flex items-center gap-4">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[16px] font-semibold">{j.query}</p>
                        <p className={cx("text-[13px] text-muted", j.status !== "failed" && "truncate")}>
                          {j.status === "failed" ? "No website found for this name. Try the website address, or search Google below." : busy ? (lastMessage.get(j.id) ?? "Starting…") : `${j.phones} phone${j.phones === 1 ? "" : "s"}, ${j.emails} email${j.emails === 1 ? "" : "s"}. Searched ${timeAgo(j.createdAt)}`}
                        </p>
                      </div>
                      {j.companyId && j.status === "done" ? (
                        <div className="flex shrink-0 flex-wrap justify-end gap-2">
                          {j.phone && (
                            <a href={`tel:${j.phone}`} className="tabular flex h-10 items-center rounded-full bg-brand px-4 text-[14px] font-semibold text-on-brand hover:bg-brand-soft">
                              Call {formatPhone(j.phone)}
                            </a>
                          )}
                          <Link href={`/app/companies/${j.companyId}`} className="flex h-10 items-center rounded-full border border-line-strong px-4 text-[14px] font-semibold hover:border-ink">
                            All contacts
                          </Link>
                        </div>
                      ) : (
                        <Badge variant={j.status === "failed" ? "strike" : "soft"} className={cx(busy && "animate-pulse motion-reduce:animate-none")}>
                          {JOB_LABEL[j.status]}
                        </Badge>
                      )}
                    </div>
                    {j.status === "failed" && <GoogleLinks company={j.query} className="mt-3" />}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </Card>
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
    <div className="mt-4 text-center text-[14px] text-muted">
      <input ref={input} type="file" accept=".xlsx,.csv" className="sr-only" id="import-file" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      Have a list already?{" "}
      <button className="font-semibold text-ink underline underline-offset-4 disabled:opacity-60" disabled={state.busy} onClick={() => input.current?.click()}>
        {state.busy ? "Importing…" : "Import a spreadsheet"}
      </button>
      <span className="mt-0.5 block text-[12px]">.xlsx or .csv with a Company column, up to {rows} rows at a time</span>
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

function CallsCard() {
  const { data } = useCallbacks();
  const act = useCallbackAction();
  const permission = useSyncExternalStore(
    () => () => undefined,
    () => (typeof Notification === "undefined" ? "denied" : Notification.permission),
    () => "denied",
  );
  const [asked, setAsked] = useState(false);
  return (
    <Card className="p-6 md:p-8 lg:col-span-2">
      <Heading aside={data && data.length > 0 ? <span className="tabular text-[14px] font-semibold text-brand">{data.length} waiting</span> : null}>Calls to make</Heading>
      {!data || data.length === 0 ? (
        <p className="mt-3 max-w-[56ch] text-[15px] text-muted">
          Nothing yet. When a company doesn&rsquo;t pick up, tap &ldquo;They didn&rsquo;t pick up&rdquo; on its page and we&rsquo;ll remind you here.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-line">
          {data.slice(0, 6).map((c) => {
            const due = new Date(c.dueAt) <= new Date();
            return (
              <li key={c.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <Link href={`/app/companies/${c.company.id}`} className="block truncate font-semibold hover:underline">{c.company.name}</Link>
                  <p className="tabular truncate text-[13px] text-muted">
                    {due ? "Call now" : `${timeUntil(c.dueAt)}, ${clock(c.dueAt)}`}. Try {c.attempt + 1}.
                  </p>
                </div>
                {c.phone ? (
                  <a href={`tel:${c.phone}`} onClick={() => act.mutate({ id: c.id, action: "done" })} className={cx("tabular flex h-10 items-center rounded-full px-4 text-[14px] font-semibold", due ? "bg-brand text-on-brand" : "border border-line-strong hover:border-ink")}>
                    Call {formatPhone(c.phone)}
                  </a>
                ) : (
                  <Button tone="outline" className="h-10 text-[13px]" onClick={() => act.mutate({ id: c.id, action: "done" })}>Mark done</Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {permission === "default" && !asked && (
        <button
          className="mt-4 text-left text-[13px] font-semibold underline underline-offset-4"
          onClick={async () => {
            await Notification.requestPermission();
            setAsked(true);
          }}
        >
          Notify me even when this tab is in the background
        </button>
      )}
    </Card>
  );
}

const CREDIT_ROWS = [
  ["site", "Company searches"],
  ["email", "Emails today"],
  ["ai", "AI drafts and web searches"],
] as const;

function GlanceCard() {
  const usage = useUsage();
  const pipeline = usePipeline();
  const gmail = useGmail();
  const replies = useInbox("replies");
  const u = usage.data;
  const followUps = (pipeline.data ?? [])
    .filter((r) => r.status === "awaiting" && r.nextFollowUpAt)
    .sort((a, b) => a.nextFollowUpAt!.localeCompare(b.nextFollowUpAt!))
    .slice(0, 3);
  const n = replies.data?.length ?? 0;
  // Recharging adds searches and AI uses; the email cap is daily, so it doesn't count here.
  const empty = u ? [u.meters.site, u.meters.ai].some((m) => m.used >= m.limit) : false;

  return (
    <Card variant="soft" className="flex flex-col gap-5 p-6 md:p-8">
      <div>
        <Heading aside={u && <Badge className="capitalize">{u.plan}</Badge>}>Credits left</Heading>
        <ul className="mt-4 space-y-3.5">
          {CREDIT_ROWS.map(([k, label]) => {
            const m = u?.meters[k];
            const left = m ? Math.max(0, m.limit - m.used) : 0;
            return (
              <li key={k}>
                <div className="flex items-baseline justify-between gap-3 text-[14px]">
                  <span className="font-semibold">{label}</span>
                  <span className={cx("tabular", m && left === 0 ? "font-semibold text-brand" : "text-muted")}>{m ? `${left} of ${m.limit}` : "–"}</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-label={`${label} left`} aria-valuenow={left} aria-valuemax={m?.limit ?? 0}>
                  <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: m ? `${(left / m.limit) * 100}%` : "0%" }} />
                </div>
              </li>
            );
          })}
        </ul>
        {u && (
          <p className="mt-4 text-[13px] text-muted">
            {creditsNote(u)}{" "}
            {u.window !== "month" && (
              <Link href="/app/billing" className={cx("font-semibold underline underline-offset-4", empty ? "text-brand" : "text-ink")}>
                Recharge
              </Link>
            )}
          </p>
        )}
      </div>

      <div className="border-t border-line-strong/60 pt-5">
        <Heading>Follow up</Heading>
        {followUps.length === 0 ? (
          <p className="mt-2 text-[14px] text-muted">After you email a company, we tell you when to nudge them.</p>
        ) : (
          <ul className="mt-3 space-y-2 text-[14px]">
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
      </div>

      <div className="border-t border-line-strong/60 pt-5">
        <Heading>Replies</Heading>
        {gmail.data && !gmail.data.inboxSyncEnabled ? (
          <p className="mt-2 text-[14px] text-muted">
            <Link href="/app/settings#gmail" className="font-semibold text-ink underline underline-offset-4">Connect Gmail</Link> to see company replies here.
          </p>
        ) : (
          <Link href="/app/inbox" className="mt-2 inline-block text-[14px] font-semibold underline underline-offset-4">
            {n} {n === 1 ? "reply" : "replies"} from companies
          </Link>
        )}
      </div>
    </Card>
  );
}

const COLS = ["to_call", "called", "awaiting", "selected", "rejected"] as const;

function BoardStrip() {
  const { data } = usePipeline();
  return (
    <Card className="p-6 md:p-8 lg:col-span-3">
      <Heading aside={<Link href="/app/board" className="text-[14px] font-semibold underline underline-offset-4">Open board</Link>}>Your companies</Heading>
      <ul className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-5">
        {COLS.map((s) => (
          <li key={s}>
            <Link href="/app/board" className="block rounded-[16px] border border-line px-4 py-4 transition-colors hover:border-ink">
              <span className={cx("display tabular block text-[36px] leading-none", s === "selected" && "text-brand", s === "rejected" && "text-muted")}>
                {data?.filter((r) => r.status === s).length ?? 0}
              </span>
              <span className="mt-2 block truncate text-[13px] font-semibold text-muted">{STATUS_UI[s].label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
