"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { api, type Jsonify } from "@/lib/client/api";
import { keys, useGmail, useInbox, useJobs, useUsage } from "@/lib/client/queries";
import type { InboxRow, JobRow } from "@/lib/data";
import { JOB_SITES, siteName } from "@/lib/job-sites";
import type { openAlert } from "@/server/modules/autopilot/autopilot.service";
import type { addJobSite, listJobSites } from "@/server/modules/autopilot/job-sites.service";
import { GmailPrompt } from "./gmail-prompt";
import { decodeEntities, timeAgo } from "./format";
import { notifyError } from "./notify";
import { BrandLoader } from "./brand-loader";
import { Badge, Button, ButtonLink, CompanyAvatar, Empty, FieldError, Label, PageHeader, Panel, cx, inputCls } from "./ui";

type Alert = Jsonify<InboxRow>;
type AlertJob = Jsonify<Awaited<ReturnType<typeof openAlert>>>["items"][number];
type Company = { name: string; jobs: AlertJob[] };

/** The server allows 10 company searches a minute. */
const SCAN_AT_ONCE = 10;

const siteOf = (a: Alert) => siteName(a.fromDomain);

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function byCompany(jobs: AlertJob[]): Company[] {
  const out: Company[] = [];
  for (const j of jobs) {
    const c = out.find((x) => same(x.name, j.companyName));
    if (c) c.jobs.push(j);
    else out.push({ name: j.companyName, jobs: [j] });
  }
  return out;
}

type Sites = Awaited<ReturnType<typeof listJobSites>>;
const sitesKey = ["autopilot", "sites"] as const;
const alertsKey = keys.inbox("alerts");

export function JobAlerts() {
  const qc = useQueryClient();
  const gmail = useGmail();
  const alerts = useInbox("alerts");
  const usage = useUsage().data;
  const canRead = Boolean(gmail.data?.canRead && gmail.data.inboxSyncEnabled);
  const sites = useQuery({ queryKey: sitesKey, queryFn: () => api<Sites>("/api/v1/autopilot/sites"), enabled: canRead });
  const [picked, setPicked] = useState<string | null>(null);
  const [site, setSite] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const check = useMutation({
    mutationFn: async () => {
      const before = new Set((qc.getQueryData<Alert[]>(alertsKey) ?? []).map((a) => a.id));
      await api("/api/inbox/sync", { method: "POST" });
      await qc.invalidateQueries({ queryKey: ["inbox"] });
      qc.invalidateQueries({ queryKey: sitesKey });
      return (qc.getQueryData<Alert[]>(alertsKey) ?? []).filter((a) => !before.has(a.id)).length;
    },
  });
  const rows = alerts.data ?? [];
  const open = rows.find((a) => a.id === picked) ?? null;
  // Every site with an alert, busiest first, then the ones someone added that haven't sent any yet.
  const counts = new Map<string, number>();
  for (const a of rows) counts.set(siteOf(a), (counts.get(siteOf(a)) ?? 0) + 1);
  const names = [...new Set([...[...counts].sort((x, y) => y[1] - x[1]).map(([n]) => n), ...(sites.data?.added ?? []).map((s) => s.name)])];
  const only = site && names.includes(site) ? site : null;
  const shown = only ? rows.filter((a) => siteOf(a) === only) : rows;

  const openAlertRow = (a: Alert) => {
    setPicked(a.id);
    qc.setQueryData<Alert[]>(alertsKey, (old) => old?.map((x) => (x.id === a.id ? { ...x, isNew: false } : x)));
  };

  return (
    <div className="mx-auto max-w-[860px]">
      <PageHeader
        title="Job Alert Autopilot"
        description="Open an alert, scan its companies, then email them from Home."
        actions={
          canRead && !open && (
            <div className="flex items-center gap-4 max-sm:flex-row-reverse">
              <span className="text-[14px] text-muted empty:hidden" role="status">{check.data === undefined || check.isPending ? "" : check.data === 0 ? "No new alerts" : `${check.data} new ${check.data === 1 ? "alert" : "alerts"}`}</span>
              <Button tone="outline" disabled={check.isPending} onClick={() => check.mutate()}>{check.isPending ? "Checking…" : "Check for new alerts"}</Button>
            </div>
          )
        }
      />
      {!gmail.data || !usage || alerts.isLoading ? (
        <BrandLoader />
      ) : usage.plan === "free" && !usage.meters.site.unlimited ? (
        <Panel title="Comes with Student, Pro and Power">
          <p className="max-w-[52ch] text-[14.5px] text-muted">Joblessly reads the job alerts in your Gmail, lists the companies that are hiring, and finds their HR emails.</p>
          <ButtonLink href="/app/billing" className="mt-5">See plans</ButtonLink>
        </Panel>
      ) : !canRead ? (
        <Panel><GmailPrompt inbox canRead={gmail.data.canRead} canSend={gmail.data.canSend} /></Panel>
      ) : open ? (
        <AlertView key={open.id} alert={open} searchesLeft={usage.meters.site.unlimited ? null : Math.max(0, usage.meters.site.limit - usage.meters.site.used)} onBack={() => setPicked(null)} />
      ) : (
        <>
          <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0" role="group" aria-label="Job sites">
            <SiteChip on={only === null} onClick={() => setSite(null)} count={rows.length}>All sites</SiteChip>
            {names.map((n) => <SiteChip key={n} on={only === n} onClick={() => setSite(n)} count={counts.get(n) ?? 0}>{n}</SiteChip>)}
            <button type="button" onClick={() => setAdding(true)} className="inline-flex h-10 max-lg:h-11 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-[14px] font-medium text-brand-soft transition-colors hover:bg-brand-tint">
              <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M8 3v10M3 8h10" /></svg>
              Add job site
            </button>
          </div>
          {shown.length === 0 ? (
            <Panel title={only ? `Nothing from ${only} yet` : "No job alerts yet"}>
              <p className="max-w-[56ch] text-[14.5px] text-muted">{only ? "Its next alert shows up here." : "Turn on email alerts on LinkedIn, Naukri, Unstop or any other job site. They show up here."}</p>
            </Panel>
          ) : (
            <ul className="surface divide-y divide-line overflow-hidden rounded-card">
              {shown.map((a) => (
                <li key={a.id}>
                  <button onClick={() => openAlertRow(a)} className="flex w-full items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-ink/[0.025] max-sm:gap-3 max-sm:px-4 max-sm:py-3.5 md:px-6">
                    <CompanyAvatar name={siteOf(a)} />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-[15.5px] font-medium [overflow-wrap:anywhere] sm:line-clamp-1">{decodeEntities(a.subject)}</span>
                      <span className="mt-0.5 block text-[14px] text-muted">{a.isNew && <span className="mr-1.5 font-medium text-brand-soft sm:hidden">New</span>}{siteOf(a)}, {timeAgo(a.receivedAt)}</span>
                    </span>
                    {a.isNew && <Badge variant="solid" className="shrink-0 max-sm:hidden">New</Badge>}
                    <svg viewBox="0 0 24 24" className="size-4 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m9 6 6 6-6 6" /></svg>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {adding && <AddSite sites={sites.data} onAdded={setSite} onClose={() => setAdding(false)} />}
    </div>
  );
}

function SiteChip({ on, count, onClick, children }: { on: boolean; count: number; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={cx("inline-flex h-10 max-lg:h-11 shrink-0 items-center gap-2 rounded-xl px-3.5 text-[14px] font-medium transition-colors", on ? "bg-brand-tint text-brand-soft" : "chip text-ink-soft")}>
      {children}
      <span className={cx("tabular font-normal", on ? "text-brand-soft" : "text-muted")}>{count}</span>
    </button>
  );
}

function AddSite({ sites, onAdded, onClose }: { sites: Sites | undefined; onAdded: (name: string) => void; onClose: () => void }) {
  const qc = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState("");
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: sitesKey }), qc.invalidateQueries({ queryKey: alertsKey })]);
  const add = useMutation({
    meta: { inline: true },
    mutationFn: async (site: string) => {
      const added = await api<Awaited<ReturnType<typeof addJobSite>>>("/api/v1/autopilot/sites", { method: "POST", json: { site } });
      await refresh();
      return added;
    },
    onSuccess: (s) => {
      onAdded(s.name);
      dialog.current?.close();
    },
  });
  const remove = useMutation({
    mutationFn: async (domain: string) => {
      await api("/api/v1/autopilot/sites", { method: "DELETE", json: { domain } });
      await refresh();
    },
  });
  const busy = add.isPending || remove.isPending;

  return createPortal(
    <dialog
      ref={(el) => {
        dialog.current = el;
        if (el && !el.open) el.showModal();
      }}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      aria-labelledby="add-site-title"
      className="rise-sm m-auto w-[min(92vw,460px)] rounded-[18px] bg-sheet p-0 text-ink"
    >
      <div className="p-6">
        <h2 id="add-site-title" className="text-[18px] font-semibold tracking-[-0.01em]">Add a job site</h2>
        <p className="mt-1.5 text-[14px] text-muted">{JOB_SITES.slice(0, 3).map((s) => s.name).join(", ")}, Unstop and {JOB_SITES.length - 4} more are read already. Add any other site that emails you jobs.</p>
        <form
          className="mt-5"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) add.mutate(text);
          }}
        >
          <Label htmlFor="site">Website or sender’s email</Label>
          <div className="flex gap-2">
            <input id="site" className={inputCls} value={text} placeholder="jobaaj.com" autoComplete="off" autoCapitalize="none" spellCheck={false} aria-describedby={add.error ? "site-error" : undefined} onChange={(e) => { add.reset(); setText(e.target.value); }} />
            <Button type="submit" className="h-11 shrink-0" disabled={busy || !text.trim()}>{add.isPending ? "Adding…" : "Add"}</Button>
          </div>
          <div id="site-error"><FieldError>{add.error?.message}</FieldError></div>
        </form>
        {sites && sites.found.length > 0 && (
          <SiteList title="Found in your inbox">
            {sites.found.map((s) => (
              <SiteRow key={s.domain} name={s.name} note={`${s.domain}, ${s.emails} ${s.emails === 1 ? "email" : "emails"}`}>
                <Button tone="outline" size="sm" disabled={busy} aria-label={`Add ${s.name}`} onClick={() => add.mutate(s.domain)}>Add</Button>
              </SiteRow>
            ))}
          </SiteList>
        )}
        {sites && sites.added.length > 0 && (
          <SiteList title="Added by you">
            {sites.added.map((s) => (
              <SiteRow key={s.domain} name={s.name} note={s.domain}>
                <Button tone="ghost" size="sm" disabled={busy} aria-label={`Remove ${s.name}`} onClick={() => remove.mutate(s.domain)}>Remove</Button>
              </SiteRow>
            ))}
          </SiteList>
        )}
        <div className="mt-6 flex justify-end">
          <Button tone="ghost" onClick={() => dialog.current?.close()}>Close</Button>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}

function SiteList({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h3 className="text-[14px] font-medium text-muted">{title}</h3>
      <ul className="mt-1.5 divide-y divide-line border-y border-line">{children}</ul>
    </section>
  );
}

function SiteRow({ name, note, children }: { name: string; note: string; children: ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-4 py-3">
      <span className="min-w-0">
        <span className="block truncate text-[15px] font-medium">{name}</span>
        <span className="block truncate text-[13.5px] text-muted">{note}</span>
      </span>
      <span className="shrink-0">{children}</span>
    </li>
  );
}

type ScanState = "none" | "busy" | "ready" | "failed";
const stateOf = (job: Jsonify<JobRow> | undefined): ScanState => (!job ? "none" : job.status === "done" ? "ready" : job.status === "failed" ? "failed" : "busy");

function AlertView({ alert, searchesLeft, onBack }: { alert: Alert; searchesLeft: number | null; onBack: () => void }) {
  const qc = useQueryClient();
  const searches = useJobs();
  const list = useQuery({
    queryKey: ["autopilot", "alert", alert.messageId],
    staleTime: 5 * 60_000,
    queryFn: () => api<Awaited<ReturnType<typeof openAlert>>>(`/api/v1/autopilot/alerts/${alert.messageId}`, { method: "POST" }),
  });
  const companies = byCompany(list.data?.items ?? []).map((c) => ({ ...c, state: stateOf(searches.data?.find((s) => same(s.query, c.name))) }));
  const waiting = companies.filter((c) => c.state === "none" || c.state === "failed");
  // Until the person changes a tick: every company that hasn't been scanned, as many as one go allows.
  const [ticked, setTicked] = useState<string[] | null>(null);
  const most = Math.min(SCAN_AT_ONCE, searchesLeft ?? SCAN_AT_ONCE);
  const chosen = ticked ? waiting.filter((c) => ticked.includes(c.name)) : waiting.filter((c) => c.state === "none").slice(0, Math.max(0, most));
  const busy = companies.filter((c) => c.state === "busy").length;
  const ready = companies.filter((c) => c.state === "ready").length;

  const scan = useMutation({
    meta: { inline: true },
    mutationFn: async (names: string[]) => {
      // One after another, so the first refusal (no searches left, list full) stops the rest.
      for (const query of names) {
        await api("/api/companies/search", { method: "POST", json: { query } });
        await qc.invalidateQueries({ queryKey: keys.jobs });
      }
    },
    onError: notifyError,
    onSettled: () => {
      setTicked(null);
      qc.invalidateQueries({ queryKey: keys.jobs });
      qc.invalidateQueries({ queryKey: keys.usage });
    },
  });
  const working = scan.isPending || busy > 0;
  const toggle = (name: string) => {
    const now = chosen.map((c) => c.name);
    setTicked(now.includes(name) ? now.filter((n) => n !== name) : [...now, name].slice(-SCAN_AT_ONCE));
  };

  return (
    <section className="surface rounded-card p-5 max-sm:p-4 md:p-7">
      <div className="flex items-center justify-between gap-3">
        <button onClick={onBack} className="-ml-1 inline-flex h-9 max-lg:h-11 items-center gap-1.5 rounded-lg pr-2 text-[14px] font-medium text-muted hover:text-ink">
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 18l-6-6 6-6" /></svg>
          All alerts
        </button>
        <a href={`https://mail.google.com/mail/u/0/#all/${alert.threadId}`} target="_blank" rel="noreferrer" className="inline-flex items-center text-[14px] font-medium text-muted underline-offset-4 hover:text-ink hover:underline max-lg:h-11">Open in Gmail</a>
      </div>
      <h2 className="mt-4 max-sm:mt-2 text-[20px] font-semibold leading-snug tracking-[-0.015em] text-balance">{decodeEntities(alert.subject)}</h2>
      <p className="mt-1 text-[14px] text-muted">{siteOf(alert)}, {timeAgo(alert.receivedAt)}</p>

      {list.isLoading || searches.isLoading ? (
        <p className="mt-8 text-[14.5px] text-muted" role="status">Finding the companies in this email…</p>
      ) : list.error ? (
        <div className="mt-8">
          <p className="text-[14.5px] text-muted" role="alert">{list.error.message}</p>
          <Button tone="outline" className="mt-4" onClick={() => void list.refetch()}>Try again</Button>
        </div>
      ) : companies.length === 0 ? (
        <Empty className="mt-8">We couldn’t find a company name in this email. Open it in Gmail to check.</Empty>
      ) : (
        <>
          <ul className="mt-6 divide-y divide-line border-y border-line max-sm:mt-4">
            {companies.map((c) => (
              <CompanyRow key={c.name} company={c} state={c.state} on={chosen.some((x) => x.name === c.name)} locked={working} onToggle={() => toggle(c.name)} />
            ))}
          </ul>
          {/* On phones the button stays above the tab bar, however long the list is. */}
          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 max-sm:sticky max-sm:bottom-[calc(env(safe-area-inset-bottom)+3.75rem)] max-sm:-mx-4 max-sm:-mb-4 max-sm:mt-0 max-sm:flex-col-reverse max-sm:items-stretch max-sm:gap-y-2 max-sm:rounded-b-card max-sm:bg-sheet max-sm:p-4 max-sm:text-center">
            {working ? (
              <Button size="lg" disabled>{busy > 1 ? `Scanning ${busy} companies…` : "Scanning…"}</Button>
            ) : (
              <>
                {ready > 0 && <ButtonLink size="lg" href="/app">{ready === 1 ? "See it on Home" : `See ${ready} companies on Home`}</ButtonLink>}
                {waiting.length > 0 && (
                  <Button size="lg" tone={ready > 0 ? "outline" : "solid"} disabled={chosen.length === 0} onClick={() => scan.mutate(chosen.map((c) => c.name))}>
                    {chosen.length === 0 ? "Pick a company" : chosen.length === 1 ? "Scan 1 company" : `Scan ${chosen.length} companies`}
                  </Button>
                )}
              </>
            )}
            <p className="text-[13.5px] text-muted" role="status">
              {working ? "This takes about a minute. You can leave this page." : waiting.length > 0 && `Uses 1 company search each.${searchesLeft === null ? "" : ` You have ${searchesLeft}.`}`}
            </p>
          </div>
        </>
      )}
    </section>
  );
}

const NOTE: Record<ScanState, { text: string; cls: string } | null> = {
  none: null,
  busy: { text: "Scanning…", cls: "text-brand" },
  ready: { text: "Ready", cls: "text-good" },
  failed: { text: "Not found", cls: "text-muted" },
};

function CompanyRow({ company, state, on, locked, onToggle }: { company: Company; state: ScanState; on: boolean; locked: boolean; onToggle: () => void }) {
  const [first, ...more] = company.jobs;
  const canPick = state === "none" || state === "failed";
  const note = NOTE[state];
  return (
    <li>
      <label className={cx("flex items-center gap-4 py-3.5", canPick && !locked && "cursor-pointer")}>
        <input type="checkbox" className="size-[18px] shrink-0 accent-[var(--color-brand)]" checked={on || !canPick} disabled={!canPick || locked} onChange={onToggle} />
        <span className="min-w-0 flex-1">
          <span className="block text-[15.5px] font-medium [overflow-wrap:anywhere]">{company.name}</span>
          <span className="mt-0.5 block text-[14px] text-muted [overflow-wrap:anywhere]">
            {[first.role, first.location].filter(Boolean).join(", ")}
            {more.length > 0 && `, and ${more.length} more ${more.length === 1 ? "job" : "jobs"}`}
          </span>
        </span>
        {note && <span className={cx("shrink-0 text-[14px] font-medium", note.cls)}>{note.text}</span>}
      </label>
    </li>
  );
}
