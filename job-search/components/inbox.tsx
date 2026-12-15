"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { api, type Jsonify } from "@/lib/client/api";
import { keys, useGmail, useInbox } from "@/lib/client/queries";
import type { InboxRow } from "@/lib/data";
import { timeAgo } from "./format";
import { Badge, Button, ButtonLink, Card, cx, type BadgeVariant } from "./ui";

const TABS = [
  { id: "replies", label: "Company replies" },
  { id: "review", label: "Needs a label" },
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

function Tab({ id, label, active, onSelect }: { id: Filter; label: string; active: boolean; onSelect: (id: Filter) => void }) {
  const n = useInbox(id).data?.length;
  return (
    <button role="tab" aria-selected={active} onClick={() => onSelect(id)} className={cx("flex h-10 items-center gap-2 whitespace-nowrap rounded-full px-4 text-[14px] font-semibold transition-colors", active ? "bg-ink text-sheet" : "text-muted hover:bg-paper hover:text-ink")}>
      {label}
      {n !== undefined && n > 0 && <span className={cx("tabular rounded-full px-1.5 text-[12px]", active ? "bg-sheet/20" : id === "review" ? "bg-brand text-on-brand" : "bg-paper")}>{n}</span>}
    </button>
  );
}

type Filter = (typeof TABS)[number]["id"];

const EMPTY: Record<Filter, string> = {
  replies: "No company replies yet. When one arrives, it shows here and the company moves on your board.",
  review: "Nothing to label. Emails the sorter isn't sure about wait here for you.",
  alerts: "No job alerts from portals yet.",
  archived: "Nothing archived. Newsletters and promotions land here, never deleted.",
};

export function Inbox() {
  const [tab, setTab] = useState<Filter>("replies");
  const gmail = useGmail();
  const list = useInbox(tab);
  const sync = useMutation({ mutationFn: () => api("/api/inbox/sync", { method: "POST" }) });

  if (gmail.data && !gmail.data.inboxSyncEnabled) {
    return (
      <Card className="mx-auto max-w-3xl p-8 md:p-12">
        <h1 className="display text-[clamp(2.2rem,5vw,3.4rem)]">See every company reply in one place.</h1>
        <ul className="mt-6 space-y-3 text-[16px]">
          {[
            "Replies from companies get labelled: interview, assessment, rejected.",
            "Your board moves on its own when a company replies.",
            "Newsletters and promotions are archived. Nothing is ever deleted.",
          ].map((t) => (
            <li key={t} className="flex gap-3"><span aria-hidden className="mt-2 size-2 shrink-0 rounded-full bg-brand" />{t}</li>
          ))}
        </ul>
        <p className="mt-6 rounded-[16px] bg-paper p-4 text-[14px] text-muted">
          Your emails stay in Gmail. We keep only the sender, subject and a one-line preview of the mail we sort. Disconnect any time in Profile and that goes too.
        </p>
        <ButtonLink href="/app/settings#gmail" size="lg" className="mt-8">Turn on inbox sorting</ButtonLink>
      </Card>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="display text-[clamp(2.4rem,5vw,3.6rem)]">Inbox</h1>
          <p className="mt-1 text-[15px] text-muted">Replies to your job emails, sorted from the noise.</p>
        </div>
        <div className="flex items-center gap-3 text-[13px] text-muted">
          {gmail.data?.lastSyncedAt && <span>Checked {timeAgo(gmail.data.lastSyncedAt)}</span>}
          <Button tone="outline" className="h-10" disabled={sync.isPending || sync.isSuccess} onClick={() => sync.mutate()}>
            {sync.isSuccess ? "Checking now…" : "Check now"}
          </Button>
        </div>
      </div>
      {sync.error && <p className="mt-2 text-[14px] font-semibold">{sync.error.message}</p>}

      <Card className="mt-6 overflow-hidden">
        <div className="flex gap-1 overflow-x-auto border-b border-line p-2" role="tablist">
          {TABS.map((t) => <Tab key={t.id} id={t.id} label={t.label} active={tab === t.id} onSelect={setTab} />)}
        </div>
        <ul className="divide-y divide-line">
          {list.data?.length === 0 && <li className="px-6 py-14 text-center text-[15px] text-muted">{EMPTY[tab]}</li>}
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
    <li className={cx("grid gap-3 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-6", m.needsReview && "bg-paper/60")}>
      <div className="min-w-0">
        <div className="flex items-baseline gap-2 text-[14px]">
          <span className="truncate font-semibold">{m.companyName ?? m.fromAddress}</span>
          {o && <Badge variant={o.badge} className="shrink-0">{o.text}</Badge>}
          <span className="ml-auto shrink-0 text-[12px] text-muted sm:ml-0">{timeAgo(m.receivedAt)}</span>
        </div>
        <p className="mt-0.5 truncate text-[15px] font-semibold">{m.subject || "(no subject)"}</p>
        <p className="line-clamp-1 text-[14px] text-muted">{m.snippet}</p>
        <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
          <span>{HOW[m.decidedBy]}{m.decidedBy === "ai" && `, ${Math.round(m.confidence * 100)}% sure`}</span>
          <a href={`https://mail.google.com/mail/u/0/#all/${m.threadId}`} target="_blank" rel="noreferrer" className="font-semibold text-ink underline underline-offset-4">Open in Gmail</a>
          {m.companyId && <Link href={`/app/companies/${m.companyId}`} className="font-semibold text-ink underline underline-offset-4">Open company</Link>}
        </p>
      </div>
      <div>
        <label className="sr-only" htmlFor={`fix-${m.id}`}>Change label</label>
        <select
          id={`fix-${m.id}`}
          value={LABELS.some((c) => c.v === current) ? current : ""}
          disabled={fix.isPending}
          onChange={(e) => e.target.value && fix.mutate(e.target.value)}
          className={cx("h-9 rounded-full border bg-sheet px-3 text-[13px] font-semibold", m.needsReview ? "border-brand" : "border-line")}
        >
          <option value="" disabled>{m.needsReview ? "Choose a label" : "Change label"}</option>
          {LABELS.map((c) => (
            <option key={c.v} value={c.v}>{c.t}</option>
          ))}
        </select>
      </div>
    </li>
  );
}
