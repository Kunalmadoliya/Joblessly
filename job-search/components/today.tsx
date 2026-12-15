"use client";

import { useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { api, ApiError } from "@/lib/client/api";
import { keys, useCallbackAction, useCallbacks, useFeed, useGmail, useInbox, useJobs, usePipeline, useSearch, useUsage } from "@/lib/client/queries";
import type { TimedEvent } from "@/lib/queue/events";
import { searchInput } from "@/lib/validators";
import { clock, formatPhone, shortDate, timeAgo, timeUntil } from "./format";
import { Badge, Button, ButtonLink, Card, FieldError, STATUS_UI, cx } from "./ui";

export function Today() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-6">
      <SearchTile />
      <QuotaTile />
      <CallsTile />
      <BoardTile />
      <FeedTile />
      <FollowUpsTile />
      <InboxTile />
      <ImportTile />
    </div>
  );
}

function Title({ children, aside, dark }: { children: React.ReactNode; aside?: React.ReactNode; dark?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className={cx("text-[15px] font-semibold", dark ? "text-[#a3a3a3]" : "text-muted")}>{children}</h2>
      {aside}
    </div>
  );
}

const JOB_LABEL: Record<string, string> = {
  queued: "Queued",
  resolving: "Finding site",
  crawling: "Reading",
  enriching: "Writing brief",
  done: "Done",
  failed: "Not found",
};

function SearchTile() {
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
      await search.mutateAsync(value.query.trim());
      formApi.reset({ query: "" });
    },
  });

  return (
    <Card className="p-6 md:col-span-4 md:p-8">
      <h1 className="display text-[clamp(2.4rem,5vw,4rem)]">Who are you calling today?</h1>
      <form
        className="mt-6 flex items-center gap-2 rounded-full border border-ink p-1.5 pl-5"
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
              <input id="q" autoFocus className="h-11 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted" placeholder="Company or website" value={f.state.value} onChange={(e) => f.handleChange(e.target.value)} />
            </>
          )}
        </form.Field>
        <form.Subscribe selector={(s) => s.isSubmitting}>
          {(busy) => (
            <Button type="submit" className="h-11" disabled={busy}>
              {busy ? "Adding…" : "Find contacts"}
            </Button>
          )}
        </form.Subscribe>
      </form>
      <form.Subscribe selector={(s) => s.fieldMeta.query?.errors?.[0]}>
        {(err) => <FieldError>{(err as { message?: string } | undefined)?.message ?? search.error?.message}</FieldError>}
      </form.Subscribe>

      <ul className="mt-6 divide-y divide-line">
        {jobs.data?.length === 0 && <li className="py-4 text-[15px] text-muted">Your searches show up here. Start with a company you&rsquo;d love to work for.</li>}
        {jobs.data?.slice(0, 6).map((j) => {
          const busy = !["done", "failed"].includes(j.status);
          return (
            <li key={j.id} className="flex items-center gap-4 py-3">
              <div className="min-w-0 flex-1">
                {j.companyId && j.status === "done" ? (
                  <Link href={`/app/companies/${j.companyId}`} className="font-semibold underline-offset-4 hover:underline">{j.query}</Link>
                ) : (
                  <span className="font-semibold">{j.query}</span>
                )}
                <p className={cx("truncate text-[13px]", j.status === "failed" ? "font-semibold text-ink" : "text-muted")}>
                  {j.status === "failed" ? j.error : busy ? (lastMessage.get(j.id) ?? "Waiting for a worker…") : `${j.pagesCrawled} pages read, ${timeAgo(j.createdAt)}`}
                </p>
              </div>
              <Badge variant={j.status === "done" ? "solid" : j.status === "failed" ? "strike" : "soft"} className={cx(busy && "animate-pulse motion-reduce:animate-none")}>
                {JOB_LABEL[j.status]}
              </Badge>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function QuotaTile() {
  const { data } = useUsage();
  if (!data) return <Card variant="inverse" className="min-h-48 md:col-span-2" />;
  const left = Math.max(0, data.limit - data.used);
  const pct = Math.min(100, (data.used / data.limit) * 100);
  return (
    <Card variant="inverse" className="flex flex-col justify-between p-6 md:col-span-2 md:p-8">
      <Title dark aside={<Badge className="border-[#444] capitalize text-sheet">{data.plan}</Badge>}>Emails left</Title>
      <div className="mt-6">
        <p className="display tabular text-[88px]">{left}</p>
        <p className="mt-1 text-[14px] text-[#a3a3a3]">of {data.limit} {data.plan === "pro" ? `until ${shortDate(data.resetsAt)}` : "today"}</p>
        <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-[#2b2b2b]" role="progressbar" aria-valuenow={data.used} aria-valuemax={data.limit} aria-label="Emails used">
          <div className="h-full rounded-full bg-sheet" style={{ width: `${pct}%` }} />
        </div>
      </div>
      {data.plan !== "lifetime" && (
        <ButtonLink href="/app/billing" tone="inverse" className="mt-6 self-start">
          {left === 0 ? "Upgrade to keep sending" : "See plans"}
        </ButtonLink>
      )}
    </Card>
  );
}

function CallsTile() {
  const { data } = useCallbacks();
  const act = useCallbackAction();
  const permission = useSyncExternalStore(
    () => () => undefined,
    () => (typeof Notification === "undefined" ? "denied" : Notification.permission),
    () => "denied",
  );
  const [asked, setAsked] = useState(false);
  return (
    <Card className="p-6 md:col-span-3 md:p-8">
      <Title aside={data && data.length > 0 ? <span className="tabular text-[13px] font-semibold">{data.length} pending</span> : null}>Calls to make</Title>
      {!data || data.length === 0 ? (
        <p className="mt-4 text-[15px] text-muted">
          Nobody to call back. When someone doesn&rsquo;t pick up, log the call on the company page and pick when to try again.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-line">
          {data.slice(0, 5).map((c) => {
            const due = new Date(c.dueAt) <= new Date();
            return (
              <li key={c.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <Link href={`/app/companies/${c.company.id}`} className="block truncate font-semibold hover:underline">{c.company.name}</Link>
                  <p className="tabular truncate text-[13px] text-muted">
                    {due ? "Due now" : `${timeUntil(c.dueAt)}, ${clock(c.dueAt)}`}. Attempt {c.attempt + 1}.
                  </p>
                </div>
                {c.phone ? (
                  <a href={`tel:${c.phone}`} onClick={() => act.mutate({ id: c.id, action: "done" })} className={cx("tabular flex h-9 items-center rounded-full px-4 text-[13px] font-semibold", due ? "bg-ink text-sheet" : "border border-line hover:border-ink")}>
                    {formatPhone(c.phone)}
                  </a>
                ) : (
                  <Button tone="outline" className="h-9 text-[13px]" onClick={() => act.mutate({ id: c.id, action: "done" })}>Done</Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {permission === "default" && !asked && (
        <button
          className="mt-4 text-[13px] font-semibold underline underline-offset-4"
          onClick={async () => {
            await Notification.requestPermission();
            setAsked(true);
          }}
        >
          Also alert me when this tab is in the background
        </button>
      )}
    </Card>
  );
}

const COLS = ["to_call", "called", "awaiting", "selected", "rejected"] as const;

function BoardTile() {
  const { data } = usePipeline();
  return (
    <Card variant="soft" className="p-6 md:col-span-3 md:p-8">
      <Title aside={<Link href="/app/board" className="text-[13px] font-semibold underline underline-offset-4">Open board</Link>}>Your board</Title>
      <ul className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-5">
        {COLS.map((s) => (
          <li key={s} className="rounded-[14px] bg-sheet px-1 py-4 text-center">
            <span className={cx("display tabular block text-[34px]", s === "rejected" && "text-muted line-through decoration-2")}>{data?.filter((r) => r.status === s).length ?? 0}</span>
            <span className="mt-1 block truncate text-[12px] font-semibold text-muted">{STATUS_UI[s].label}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function describe(e: TimedEvent): string {
  switch (e.type) {
    case "crawl.progress": return e.message;
    case "contacts.found": return `Found ${e.phones} phone number${e.phones === 1 ? "" : "s"} and ${e.emails} email${e.emails === 1 ? "" : "s"}`;
    case "company.enriched": return "Company brief is ready";
    case "email.sent": return "Email sent from your Gmail";
    case "email.failed": return `Email not sent: ${e.message}`;
    case "inbox.synced": return `Inbox sorted: ${e.newMessages} new, ${e.companyReplies} from companies, ${e.archived} archived`;
    case "pipeline.changed": return `Board updated: ${e.reason}`;
    case "followup.due": return `Time to follow up with ${e.companyName}`;
    case "callback.due": return `Call ${e.companyName} again`;
  }
}

function FeedTile() {
  const { data } = useFeed();
  return (
    <Card className="p-6 md:col-span-2">
      <Title aside={<span className="flex items-center gap-1.5 text-[12px] font-semibold"><span className="size-1.5 animate-pulse rounded-full bg-ink motion-reduce:animate-none" aria-hidden />Live</span>}>
        Just now
      </Title>
      <ol className="mt-4 max-h-60 space-y-3 overflow-y-auto text-[14px]" aria-live="polite">
        {(data ?? []).length === 0 && <li className="text-muted">Searches, sends, replies and reminders appear here as they happen.</li>}
        {(data ?? []).slice(0, 12).map((e, i) => (
          <li key={`${e.at}-${i}`}>
            <span className="block text-[12px] text-muted">{timeAgo(e.at)}</span>
            <span className={e.type === "email.failed" ? "font-semibold" : ""}>{describe(e)}</span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function FollowUpsTile() {
  const { data } = usePipeline();
  const due = (data ?? [])
    .filter((r) => r.status === "awaiting" && r.nextFollowUpAt)
    .sort((a, b) => a.nextFollowUpAt!.localeCompare(b.nextFollowUpAt!))
    .slice(0, 5);
  return (
    <Card className="p-6 md:col-span-2">
      <Title>Follow up next</Title>
      {due.length === 0 ? (
        <p className="mt-4 text-[14px] text-muted">When you email a company, its follow-up date shows up here.</p>
      ) : (
        <ul className="mt-4 space-y-2.5 text-[14px]">
          {due.map((r) => {
            const overdue = new Date(r.nextFollowUpAt!) < new Date();
            return (
              <li key={r.id} className="flex justify-between gap-3">
                <Link href={`/app/companies/${r.company.id}`} className="truncate font-semibold hover:underline">{r.company.name}</Link>
                <span className={cx("tabular shrink-0", overdue ? "font-semibold" : "text-muted")}>{overdue ? "Due now" : shortDate(r.nextFollowUpAt!)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function InboxTile() {
  const gmail = useGmail();
  const replies = useInbox("replies");
  const review = useInbox("review");
  const g = gmail.data;
  return (
    <Card variant="soft" className="flex flex-col p-6 md:col-span-2">
      <Title>Replies from companies</Title>
      {!g ? null : !g.inboxSyncEnabled ? (
        <>
          <p className="mt-4 flex-1 text-[14px] text-muted">Turn on inbox sorting and replies move your board on their own. Newsletters get archived. Nothing is deleted.</p>
          <ButtonLink href="/app/settings#gmail" tone="outline" className="mt-5 self-start">Turn on</ButtonLink>
        </>
      ) : (
        <>
          <div className="mt-4 flex flex-1 gap-8">
            <p>
              <span className="display tabular block text-[48px]">{replies.data?.length ?? 0}</span>
              <span className="text-[13px] text-muted">replies</span>
            </p>
            <p>
              <span className="display tabular block text-[48px]">{review.data?.length ?? 0}</span>
              <span className="text-[13px] text-muted">need a label</span>
            </p>
          </div>
          <p className="mt-3 text-[12px] text-muted">{g.lastSyncedAt ? `Checked ${timeAgo(g.lastSyncedAt)}` : "First check is running"}</p>
          <ButtonLink href="/app/inbox" tone="outline" className="mt-4 self-start">Open inbox</ButtonLink>
        </>
      )}
    </Card>
  );
}

type ImportReport = { added: number; queued: number; skipped: { row: number; reason: string }[] };

function ImportTile() {
  const qc = useQueryClient();
  const [state, setState] = useState<{ busy: boolean; report?: ImportReport; error?: string }>({ busy: false });
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    setState({ busy: true });
    const body = new FormData();
    body.set("file", file);
    try {
      const report = await api<ImportReport>("/api/import", { method: "POST", body });
      setState({ busy: false, report });
      qc.invalidateQueries({ queryKey: keys.pipeline });
      qc.invalidateQueries({ queryKey: keys.jobs });
    } catch (e) {
      setState({ busy: false, error: e instanceof ApiError ? e.message : "Upload failed. Try again." });
    }
  }

  return (
    <Card
      variant="dashed"
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.files[0];
        if (f) void upload(f);
      }}
      className={cx("grid gap-5 p-6 transition-colors md:col-span-6 md:grid-cols-[1fr_auto] md:items-center md:p-8", over && "border-ink bg-paper")}
    >
      <div>
        <h2 className="display text-[32px]">Already have a list?</h2>
        <p className="mt-2 max-w-[60ch] text-[15px] text-muted">
          Drop an .xlsx or .csv here. The first row needs a <strong className="text-ink">Company</strong> column. Website, Phone, Email and Notes are optional. Up to 500 rows.
        </p>
        <FieldError>{state.error}</FieldError>
        {state.report && (
          <p className="mt-3 text-[14px]" role="status">
            Added {state.report.added} to your board. Reading {state.report.queued} website{state.report.queued === 1 ? "" : "s"} now.
            {state.report.skipped.length > 0 && (
              <span className="block text-muted">
                Skipped {state.report.skipped.length}: {state.report.skipped.slice(0, 3).map((s) => `row ${s.row} (${s.reason})`).join(", ")}
              </span>
            )}
          </p>
        )}
      </div>
      <input ref={input} type="file" accept=".xlsx,.csv" className="sr-only" id="import-file" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      <Button size="lg" disabled={state.busy} onClick={() => input.current?.click()}>
        {state.busy ? "Importing…" : "Choose file"}
      </Button>
    </Card>
  );
}
