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
  { id: "review", label: "Needs your label" },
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

export function Inbox() {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("replies");
  const gmail = useGmail();
  const list = useInbox(tab);
  const sync = useMutation({ mutationFn: () => api("/api/inbox/sync", { method: "POST" }) });

  if (gmail.data && !gmail.data.inboxSyncEnabled) {
    return (
      <Card variant="inverse" className="max-w-3xl p-8 md:p-12">
        <h1 className="display text-[clamp(2.4rem,5vw,4rem)]">Replies sorted. Noise archived.</h1>
        <p className="mt-5 max-w-xl text-[16px] text-[#a3a3a3]">
          Joblessly reads the last 2 days of mail every 10 minutes. Company replies get labelled and move your board. Newsletters go to
          &ldquo;Joblessly/Sorted out&rdquo; and leave your inbox. Nothing is deleted.
        </p>
        <ButtonLink href="/app/settings#gmail" tone="inverse" size="lg" className="mt-8">Turn on inbox sorting</ButtonLink>
      </Card>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="display text-[clamp(2.6rem,6vw,4.5rem)]">Inbox.</h1>
        <div className="flex items-center gap-3 text-[13px] text-muted">
          {gmail.data?.lastSyncedAt && <span>Checked {timeAgo(gmail.data.lastSyncedAt)}</span>}
          <Button tone="outline" disabled={sync.isPending || sync.isSuccess} onClick={() => sync.mutate()}>
            {sync.isSuccess ? "Checking now…" : "Check now"}
          </Button>
        </div>
      </div>
      {sync.error && <p className="mt-2 text-[14px] font-semibold">{sync.error.message}</p>}

      <div className="mt-8 flex gap-1 overflow-x-auto" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={cx("h-10 whitespace-nowrap rounded-full px-4 text-[14px] font-semibold", tab === t.id ? "bg-ink text-sheet" : "text-muted hover:text-ink")}>
            {t.label}
          </button>
        ))}
      </div>

      <ul className="mt-5 space-y-2">
        {list.data?.length === 0 && (
          <li className="py-10 text-[15px] text-muted">
            {tab === "replies" ? "No company replies yet. When one arrives, it shows here and your board updates." : tab === "review" ? "Nothing to label. Emails the sorter isn't sure about show up here." : "Nothing here."}
          </li>
        )}
        {list.data?.map((m) => <Message key={m.id} m={m} />)}
      </ul>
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
    <li>
      <Card variant={m.needsReview ? "dashed" : "plain"} className="grid gap-4 p-5 sm:grid-cols-[1fr_auto] sm:items-center">
        <div className="min-w-0">
          <p className="truncate text-[14px]">
            <span className="font-semibold">{m.companyName ?? m.fromAddress}</span>
            <span className="ml-2 text-muted">{timeAgo(m.receivedAt)}</span>
          </p>
          <p className="truncate text-[16px] font-semibold">{m.subject}</p>
          <p className="line-clamp-2 text-[14px] text-muted">{m.snippet}</p>
          <p className="mt-1.5 text-[12px] text-muted">
            {HOW[m.decidedBy]}
            {m.decidedBy === "ai" && `, ${Math.round(m.confidence * 100)}% sure`}
            {m.companyId && (
              <Link href={`/app/companies/${m.companyId}`} className="ml-3 font-semibold text-ink underline underline-offset-4">Open company</Link>
            )}
          </p>
        </div>
        <div className="flex items-center gap-3 sm:flex-col sm:items-end">
          {o && <Badge variant={o.badge}>{o.text}</Badge>}
          <label className="sr-only" htmlFor={`fix-${m.id}`}>Change label</label>
          <select
            id={`fix-${m.id}`}
            value={LABELS.some((c) => c.v === current) ? current : ""}
            disabled={fix.isPending}
            onChange={(e) => e.target.value && fix.mutate(e.target.value)}
            className="h-9 rounded-full border border-line bg-sheet px-3 text-[13px] font-semibold"
          >
            <option value="" disabled>{m.needsReview ? "Choose a label" : "Change label"}</option>
            {LABELS.map((c) => (
              <option key={c.v} value={c.v}>{c.t}</option>
            ))}
          </select>
        </div>
      </Card>
    </li>
  );
}
