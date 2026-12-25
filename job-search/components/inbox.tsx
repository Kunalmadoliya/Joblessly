"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { api, type Jsonify } from "@/lib/client/api";
import { keys, useGmail, useInbox } from "@/lib/client/queries";
import type { InboxRow } from "@/lib/data";
import type { SyncResult } from "@/server/modules/inbox/inbox-sync.service";
import { decodeEntities, timeAgo } from "./format";
import { BrandLoader } from "./brand-loader";
import { Segmented } from "./motion";
import { Badge, Button, ButtonLink, Card, PageHeader, cx, type BadgeVariant } from "./ui";

const TABS = [
  { id: "replies", label: "Replies" },
  { id: "review", label: "To label" },
  { id: "alerts", label: "Job alerts" },
  { id: "archived", label: "Archived" },
] as const;

const OUTCOME: Record<string, { text: string; badge: BadgeVariant }> = {
  selected: { text: "Selected", badge: "solid" },
  interview: { text: "Interview", badge: "solid" },
  assessment: { text: "Assessment", badge: "outline" },
  info_request: { text: "Wants details", badge: "outline" },
  auto_ack: { text: "Received", badge: "soft" },
  rejected: { text: "Rejected", badge: "strike" },
  other: { text: "Replied", badge: "soft" },
};

const HOW: Record<string, string> = {
  gmail: "Gmail marked it",
  thread: "Reply to your email",
  domain: "From a company on your board",
  memory: "You labelled this sender before",
  rules: "Newsletter or job board",
  ai: "AI read it",
  user: "Your label",
};

const LABELS = [
  { v: "company_reply:interview", t: "Interview" },
  { v: "company_reply:assessment", t: "Assessment" },
  { v: "company_reply:selected", t: "Selected" },
  { v: "company_reply:rejected", t: "Rejected" },
  { v: "company_reply:info_request", t: "Wants details" },
  { v: "company_reply:auto_ack", t: "Auto receipt" },
  { v: "company_reply:other", t: "Other reply" },
  { v: "job_alert:", t: "Job alert" },
  { v: "noise:", t: "Not relevant" },
];

function TabLabel({ id, label }: { id: Filter; label: string }) {
  const n = useInbox(id).data?.length;
  return (
    <>
      {label}
      {n !== undefined && n > 0 && (
        <span className={cx("tabular min-w-5 rounded-full px-1.5 text-center text-[12px] leading-5", id === "review" ? "bg-brand text-on-brand" : "bg-line text-ink")}>{n}</span>
      )}
    </>
  );
}

type Filter = (typeof TABS)[number]["id"];

const EMPTY: Record<Filter, [string, string]> = {
  replies: ["No replies yet", "Company replies show up here."],
  review: ["All sorted", "Emails we're unsure about wait here."],
  alerts: ["No job alerts", "Alerts from job portals land here."],
  archived: ["Nothing archived", "Newsletters go here. Nothing is deleted."],
};

export function Inbox() {
  const [tab, setTab] = useState<Filter>("replies");
  const gmail = useGmail();
  const list = useInbox(tab);
  const qc = useQueryClient();
  const sync = useMutation({
    mutationFn: () => api<SyncResult>("/api/inbox/sync", { method: "POST" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["inbox"] });
      qc.invalidateQueries({ queryKey: keys.gmail });
    },
  });

  if (gmail.data && !gmail.data.inboxSyncEnabled) {
    return (
      <div>
        <PageHeader title="Inbox" />
        <Card className="p-6 md:p-7">
          <span aria-hidden className="gloss gloss-sky grid size-11 place-items-center rounded-full">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 13.5 6 5.5h12l2.5 8V19a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1z" /><path d="M3.5 13.5h5l1 2h5l1-2h5" /></svg>
          </span>
          <h2 className="mt-4 max-w-xl text-[18px] font-semibold tracking-[-0.01em]">Every company reply in one place</h2>
          <ul className="mt-4 space-y-2.5 text-[14px] text-ink-soft">
            {["Replies labelled: interview, assessment, rejected.", "Your board updates when a company replies.", "Newsletters archived. Nothing deleted."].map((t) => (
              <li key={t} className="flex gap-2.5">
                <svg viewBox="0 0 20 20" aria-hidden className="mt-0.5 size-[18px] shrink-0 text-brand"><circle cx="10" cy="10" r="9" fill="currentColor" opacity="0.12" /><path d="m6.5 10.2 2.3 2.3 4.7-4.9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                {t}
              </li>
            ))}
          </ul>
          <ButtonLink href="/app/account#gmail" className="mt-6 h-11 px-6">Turn on inbox sorting</ButtonLink>
        </Card>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Inbox"
        description={gmail.data?.lastSyncedAt ? `Checked ${timeAgo(gmail.data.lastSyncedAt)}` : "Company replies, sorted from the noise."}
        actions={
          <>
            <Button tone="outline" size="sm" disabled={sync.isPending} onClick={() => sync.mutate()}>
              {sync.isPending ? "Checking…" : "Check now"}
            </Button>
          </>
        }
      />
      {sync.error && <p className="-mt-3 mb-4 text-[14px] font-medium text-brand" role="alert">{sync.error.message}</p>}
      {sync.data && (
        <p className="-mt-3 mb-4 text-[14px] text-muted" role="status">
          {sync.data.status === "busy" ? "Already checking. The list updates when it's done." : sync.data.newMessages ? `${sync.data.newMessages} new ${sync.data.newMessages === 1 ? "email" : "emails"} checked.` : "No new email."}
        </p>
      )}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto p-3 [scrollbar-width:none]">
          <Segmented
            role="tablist"
            label="Mail"
            value={tab}
            onChange={setTab}
            options={TABS.map((t) => ({ value: t.id, label: <TabLabel id={t.id} label={t.label} /> }))}
            className="well w-max rounded-[10px] p-1"
            itemClassName="h-9 px-3.5 text-[13px]"
          />
        </div>
        <ul className="space-y-2.5 px-3 pb-3">
          {list.isLoading && <li><BrandLoader className="min-h-[260px]" /></li>}
          {list.data?.length === 0 && (
            <li className="px-6 py-14 text-center">
              <p className="text-[15px] font-medium">{EMPTY[tab][0]}</p>
              <p className="mt-1 text-[13px] text-muted">{EMPTY[tab][1]}</p>
            </li>
          )}
          {list.data?.map((m) => <Message key={m.id} m={m} />)}
        </ul>
      </Card>
    </div>
  );
}

function Message({ m }: { m: Jsonify<InboxRow> }) {
  const qc = useQueryClient();
  const fix = useMutation({
    mutationFn: (v: string) => {
      const [category, outcome] = v.split(":");
      return api(`/api/inbox/${m.id}`, { method: "PATCH", json: { category, outcome: outcome || null } });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["inbox"] });
      qc.invalidateQueries({ queryKey: keys.pipeline });
    },
  });
  const o = m.outcome ? OUTCOME[m.outcome] : null;
  const current = `${m.category}:${m.outcome ?? ""}`;

  return (
    <li className={cx("tile tile-hover flex gap-3 rounded-xl px-4 py-4 sm:px-5", m.needsReview && "outline outline-1 outline-brand/40")}>
      <span aria-hidden className={cx("gloss mt-0.5 grid size-9 shrink-0 place-items-center rounded-full text-[13px] font-semibold", ["gloss-sky", "gloss-violet", "gloss-mint", "gloss-sun"][(m.companyName ?? m.fromAddress).charCodeAt(0) % 4])}>
        {(m.companyName ?? m.fromAddress).trim()[0]?.toUpperCase() ?? "?"}
      </span>
      <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-[14px]">
          <span className="truncate font-medium">{m.companyName ?? m.fromAddress}</span>
          {o && <Badge variant={o.badge} className="shrink-0">{o.text}</Badge>}
          <span className="tabular ml-auto shrink-0 text-[12px] text-muted">{timeAgo(m.receivedAt)}</span>
        </div>
        <p className="mt-0.5 truncate text-[14px] text-ink-soft">{m.subject ? decodeEntities(m.subject) : "(no subject)"}</p>
        <p className="line-clamp-1 text-[13px] text-muted">{decodeEntities(m.snippet)}</p>
        <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
          <span>{HOW[m.decidedBy]}{m.decidedBy === "ai" && `, ${Math.round(m.confidence * 100)}% sure`}</span>
          <a href={`https://mail.google.com/mail/u/0/#all/${m.threadId}`} target="_blank" rel="noreferrer" className="font-medium text-brand hover:underline">Open in Gmail</a>
          {m.companyId && <Link href={`/app/companies/${m.companyId}`} className="font-medium text-brand hover:underline">Open company</Link>}
        </p>
      </div>
      <div>
        <label className="sr-only" htmlFor={`fix-${m.id}`}>Change label</label>
        <select
          id={`fix-${m.id}`}
          value={LABELS.some((c) => c.v === current) ? current : ""}
          disabled={fix.isPending}
          onChange={(e) => e.target.value && fix.mutate(e.target.value)}
          className={cx("h-9 w-full cursor-pointer rounded-[10px] border bg-sheet px-3 text-[13px] sm:w-40", m.needsReview ? "border-brand text-brand" : "border-line text-ink-soft")}
        >
          <option value="" disabled>{m.needsReview ? "Choose a label" : "Change label"}</option>
          {LABELS.map((c) => (
            <option key={c.v} value={c.v}>{c.t}</option>
          ))}
        </select>
      </div>
      </div>
    </li>
  );
}
