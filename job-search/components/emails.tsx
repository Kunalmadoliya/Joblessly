"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { api, ApiError, type Jsonify } from "@/lib/client/api";
import { keys, useEmail, useEmails, useGmail, useInbox, useProfile, type EmailDetail, type EmailListRow } from "@/lib/client/queries";
import type { InboxRow } from "@/lib/data";
import { INBOX_ACCESS } from "@/lib/gmail-scopes";
import { sendInput } from "@/lib/validators";
import type { SyncResult } from "@/server/modules/inbox/inbox-sync.service";
import type { SentRow } from "@/server/modules/inbox/inbox.repository";
import type { listMail, openMail } from "@/server/modules/inbox/mailbox.service";
import { decodeEntities, timeAgo } from "./format";
import { GmailMark, useConnectGmail, useInboxSorting } from "./gmail";
import { Segmented } from "./motion";
import { Pager } from "./pager";
import { Badge, Button, CompanyAvatar, FieldError, Label, PageHeader, TextLink, cx, inputCls, textareaCls, type BadgeVariant } from "./ui";

const MailBody = dynamic(() => import("./mail-body"), { loading: () => <p className="text-muted">Opening…</p> });
const MailFrame = dynamic(() => import("./mail-frame"), { loading: () => <p className="text-muted">Opening…</p> });

type MailPage = Jsonify<Awaited<ReturnType<typeof listMail>>>;
type FullMail = Jsonify<Awaited<ReturnType<typeof openMail>>>;

export const EMAIL_STATUS: Record<EmailDetail["status"], { label: string; badge: BadgeVariant }> = {
  draft: { label: "Draft", badge: "dashed" },
  sending: { label: "Sending…", badge: "soft" },
  sent: { label: "Sent", badge: "solid" },
  failed: { label: "Not sent", badge: "outline" },
};

const OUTCOME: Record<string, { text: string; badge: BadgeVariant }> = {
  selected: { text: "Selected", badge: "solid" },
  interview: { text: "Interview", badge: "solid" },
  assessment: { text: "Assessment", badge: "solid" },
  info_request: { text: "Wants details", badge: "outline" },
  auto_ack: { text: "Received", badge: "soft" },
  rejected: { text: "Rejected", badge: "strike" },
  other: { text: "Replied", badge: "soft" },
};

const LABELS = [
  ["company_reply:interview", "Interview"],
  ["company_reply:assessment", "Assessment"],
  ["company_reply:selected", "Selected"],
  ["company_reply:rejected", "Rejected"],
  ["company_reply:info_request", "Wants details"],
  ["company_reply:auto_ack", "Received"],
  ["company_reply:other", "Other reply"],
  ["job_alert:", "Job alert"],
  ["noise:", "Not a job email"],
] as const;

type Tab = "replies" | "sent" | "drafts" | "alerts" | "all";
const EMPTY: Record<Tab, [string, string]> = {
  replies: ["No replies yet", "When a company answers your email, it shows up here."],
  sent: ["Nothing sent yet", "Open a company and press Write email."],
  drafts: ["No drafts", "Emails you start but don't send wait here."],
  alerts: ["No job alerts", "Alerts from job portals land here."],
  all: ["Nothing here", "Your Gmail inbox is empty."],
};

/** Every tab turns its own data into these rows, so there is one list and one reading pane. */
type Row = {
  id: string;
  name: string;
  subject: string;
  preview: string;
  when: string | null;
  badge?: { text: string; badge: BadgeVariant };
  unread?: boolean;
  /** Set when the message lives in Gmail; otherwise `id` is one of our own emails. */
  gmailId?: string;
  reply?: Jsonify<InboxRow>;
};

const fromInbox = (m: Jsonify<InboxRow>): Row => ({
  id: m.id,
  name: m.companyName ?? m.fromAddress,
  subject: decodeEntities(m.subject),
  preview: decodeEntities(m.snippet),
  when: m.receivedAt,
  badge: m.outcome ? OUTCOME[m.outcome] : undefined,
  gmailId: m.messageId,
  reply: m,
});
const fromSent = (e: Jsonify<SentRow>): Row => ({
  id: e.id,
  name: e.companyName,
  subject: e.subject,
  preview: e.snippet,
  when: e.sentAt,
  badge: e.bounced ? { text: "Bounced", badge: "strike" } : e.replied ? { text: "Replied", badge: "solid" } : undefined,
});
const fromEmail = (e: Jsonify<EmailListRow>): Row => ({
  id: e.id,
  name: e.companyName,
  subject: e.subject,
  preview: e.status === "failed" && e.error ? e.error : `To ${e.toAddress}`,
  when: e.updatedAt,
  badge: e.status === "draft" ? undefined : { text: EMAIL_STATUS[e.status].label, badge: EMAIL_STATUS[e.status].badge },
});

const PER_PAGE = 15;
const WIDE = "(min-width: 1024px)";
const subscribeWide = (cb: () => void) => {
  const m = matchMedia(WIDE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

export function EmailsPage() {
  const open = useSearchParams().get("open");
  const qc = useQueryClient();
  const gmail = useGmail();
  const canRead = gmail.data?.canRead === true && gmail.data.inboxSyncEnabled;

  const emails = useEmails();
  const replies = useInbox("replies");
  const alerts = useInbox("alerts");
  const sent = useQuery({ queryKey: keys.sent, queryFn: () => api<SentRow[]>("/api/inbox/sent") });

  const linked = open ? emails.data?.find((e) => e.id === open) : undefined;
  const [picked, setPicked] = useState<Tab | null>(null);
  const tab: Tab = picked ?? (linked ? (linked.status === "draft" || linked.status === "failed" ? "drafts" : "sent") : INBOX_ACCESS ? "replies" : "sent");
  const [selected, setSelected] = useState<string | null>(open);
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState("");
  const [gmailSearch, setGmailSearch] = useState("");
  const [turned, setTurned] = useState<number | null>(null);
  const listTop = useRef<HTMLDivElement>(null);

  const mail = useInfiniteQuery({
    queryKey: ["inbox", "mail", gmailSearch],
    enabled: tab === "all" && gmail.data?.canRead === true,
    initialPageParam: "",
    queryFn: ({ pageParam }) => api<MailPage>(`/api/inbox/mail?${new URLSearchParams({ q: gmailSearch, page: pageParam })}`),
    getNextPageParam: (last) => last.nextPageToken ?? undefined,
  });
  const sync = useMutation({
    mutationFn: () => api<SyncResult>("/api/inbox/sync", { method: "POST" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["inbox"] });
      qc.invalidateQueries({ queryKey: keys.gmail });
    },
  });

  // The two lists load separately. An email that has just gone out must not vanish until the second one catches up.
  const sentIds = new Set(sent.data?.map((e) => e.id));
  const oldestSent = sent.data?.at(-1)?.sentAt ?? "";
  const justSent = (id: string) => {
    const at = emails.data?.find((e) => e.id === id)?.sentAt;
    return !sentIds.has(id) && !!at && at > oldestSent;
  };

  const lists: Record<Tab, { rows: Row[]; loading: boolean; error: Error | null }> = {
    replies: { rows: replies.data?.map(fromInbox) ?? [], loading: replies.isLoading, error: replies.error },
    alerts: { rows: alerts.data?.map(fromInbox) ?? [], loading: alerts.isLoading, error: alerts.error },
    drafts: { rows: emails.data?.filter((e) => e.status === "draft" || e.status === "failed").map(fromEmail) ?? [], loading: emails.isLoading, error: emails.error },
    sent: {
      rows: [...(emails.data?.filter((e) => e.status === "sending" || (e.status === "sent" && justSent(e.id))).map(fromEmail) ?? []), ...(sent.data?.map(fromSent) ?? [])],
      loading: sent.isLoading || emails.isLoading,
      error: sent.error,
    },
    all: {
      rows:
        mail.data?.pages.flatMap((p) => p.items).map((m) => ({ id: m.id, gmailId: m.id, name: m.from, subject: decodeEntities(m.subject), preview: decodeEntities(m.snippet), when: m.receivedAt, unread: m.unread })) ?? [],
      loading: mail.isLoading,
      error: mail.data ? null : mail.error,
    },
  };

  const list = lists[tab];
  const q = text.trim().toLowerCase();
  const rows = q && tab !== "all" ? list.rows.filter((r) => `${r.name} ${r.subject} ${r.preview}`.toLowerCase().includes(q)) : list.rows;
  // Gmail hands out one page at a time and never says how many there are, so its last button is the next page to fetch.
  const gmailPages = mail.data?.pages ?? [];
  const pages = Math.max(1, tab === "all" ? gmailPages.length + (mail.hasNextPage ? 1 : 0) : Math.ceil(rows.length / PER_PAGE));
  const linkedAt = rows.findIndex((r) => r.id === selected);
  const page = Math.min(turned ?? (tab === "all" ? 1 : Math.floor(Math.max(0, linkedAt) / PER_PAGE) + 1), tab === "all" ? Math.max(1, gmailPages.length) : pages);
  const first = tab === "all" ? gmailPages.slice(0, page - 1).reduce((n, p) => n + p.items.length, 0) : (page - 1) * PER_PAGE;
  const visible = rows.slice(first, first + (tab === "all" ? (gmailPages[page - 1]?.items.length ?? 0) : PER_PAGE));
  const turn = async (n: number) => {
    if (tab === "all" && n > gmailPages.length) {
      const r = await mail.fetchNextPage();
      if (r.isError) return;
    }
    setTurned(n);
    setSelected(null);
    listTop.current?.scrollTo({ top: 0 });
    if (!wide) window.scrollTo({ top: 0 });
  };
  const wide = useSyncExternalStore(subscribeWide, () => matchMedia(WIDE).matches, () => false);
  const current = writing ? null : (rows.find((r) => r.id === selected) ?? (wide ? visible[0] : undefined) ?? null);
  const reading = writing || current !== null;
  const needsGmail = gmail.data !== undefined && (tab === "all" ? !gmail.data.canRead : tab === "replies" || tab === "alerts" ? !canRead : tab === "sent" && !gmail.data.canSend && !list.loading && !list.error && list.rows.length === 0);

  const go = (t: Tab) => {
    setPicked(t);
    setSelected(null);
    setWriting(false);
    setText("");
    setGmailSearch("");
    setTurned(null);
  };
  const count = (t: Tab) => (t === "all" ? 0 : lists[t].rows.length);
  const tabs = ([["replies", "Replies"], ["sent", "Sent"], ["drafts", "Drafts"], ["alerts", "Alerts"], ["all", "All"]] as const).filter(([t]) => INBOX_ACCESS || t === "sent" || t === "drafts").map(([value, short]) => ({
    value,
    label: (
      <>
        <span>
          {value === "alerts" && <span className="hidden sm:inline">Job </span>}
          <span className={cx(value === "alerts" && "sm:lowercase")}>{short}</span>
          {value === "all" && <span className="hidden sm:inline"> mail</span>}
        </span>
        {count(value) > 0 && <span className="tabular text-[12px] font-medium opacity-60">{count(value)}</span>}
      </>
    ),
  }));

  return (
    <div className="lg:flex lg:h-[calc(100svh-64px)] lg:min-h-[440px] lg:flex-col">
      <PageHeader
        title="Emails"
        className={cx("!mb-4", reading && "max-lg:hidden")}
        actions={
          <>
            {canRead && (
              <Button tone="outline" size="sm" disabled={sync.isPending} onClick={() => sync.mutate()} title={gmail.data?.lastSyncedAt ? `Checked ${timeAgo(gmail.data.lastSyncedAt)}` : undefined}>
                {sync.isPending ? "Checking…" : "Check now"}
              </Button>
            )}
            {gmail.data?.canSend && <Button size="sm" onClick={() => setWriting(true)}>Write email</Button>}
          </>
        }
      />
      {sync.error && <p className="mb-3 text-[13.5px] font-medium" role="alert">{sync.error.message}</p>}
      {sync.data && !sync.isPending && (
        <p className="mb-3 text-[13.5px] text-muted" role="status">
          {sync.data.status === "busy" ? "Already checking. The list updates when it's done." : sync.data.newMessages ? `${sync.data.newMessages} new ${sync.data.newMessages === 1 ? "email" : "emails"} checked.` : "No new email."}
        </p>
      )}

      <div className={cx("mb-3 flex flex-wrap items-center justify-between gap-3", reading && "max-lg:hidden")}>
        <Segmented role="tablist" label="Emails" value={tab} onChange={go} options={tabs} className="w-full !gap-0.5 sm:w-auto" itemClassName="!h-9 !gap-1.5 !px-2 flex-1 !text-[13px] !font-medium sm:!px-3 sm:!text-[14.5px]" />
        {!needsGmail && (
          <form
            role="search"
            className="w-full sm:w-60"
            onSubmit={(e) => {
              e.preventDefault();
              if (tab !== "all") return;
              setGmailSearch(text.trim());
              setTurned(null);
            }}
          >
            <label className="sr-only" htmlFor="mail-search">Search emails</label>
            <input id="mail-search" type="search" value={text} onChange={(e) => { setText(e.target.value); if (tab !== "all") setTurned(null); }} placeholder={tab === "all" ? "Search Gmail, press Enter" : "Search"} className={cx(inputCls, "!h-9 !rounded-[10px] !px-3 max-lg:!text-[16px] lg:!text-[14.5px]")} />
          </form>
        )}
      </div>

      <div className="surface overflow-hidden rounded-card lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(280px,min(410px,36%))_minmax(0,1fr)]">
        {needsGmail && !writing ? (
          <GmailPrompt canRead={gmail.data!.canRead} canSend={gmail.data!.canSend} />
        ) : (
          <>
            <div className={cx("flex min-w-0 flex-col lg:min-h-0", reading && "max-lg:hidden")}>
              <div ref={listTop} className="relative lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                {list.loading ? (
                  <Skeleton />
                ) : list.error ? (
                  <p className="p-6 text-[14px] font-medium" role="alert">{list.error.message}</p>
                ) : rows.length === 0 ? (
                  <div className="px-6 py-16 text-center">
                    <p className="text-[14.5px] font-medium">{q || gmailSearch ? "Nothing matches" : EMPTY[tab][0]}</p>
                    <p className="mt-1 text-[13px] text-muted">{q || gmailSearch ? "Try a company name or a word from the subject." : EMPTY[tab][1]}</p>
                  </div>
                ) : (
                  <ul>
                    {visible.map((r) => (
                      <ListRow
                        key={r.id}
                        row={r}
                        on={r.id === current?.id}
                        onOpen={() => {
                          setWriting(false);
                          setSelected(r.id);
                          if (!wide) window.scrollTo({ top: 0 });
                        }}
                      />
                    ))}
                  </ul>
                )}
                {tab === "all" && rows.length > 0 && <p className="px-4 py-4 text-center text-[12.5px] text-muted">Loaded live from Gmail. Not saved in Joblessly.</p>}
              </div>
              {tab === "all" && mail.isFetchNextPageError && <p className="shrink-0 px-4 pt-2 text-center text-[13px] font-medium" role="alert">That page didn&apos;t load. Try again.</p>}
              {rows.length > 0 && !list.loading && <Pager label="Email pages" page={page} pages={pages} busy={mail.isFetchingNextPage} onChange={(n) => void turn(n)} className="shrink-0 justify-center border-t border-line p-2" />}
            </div>

            <div className={cx("relative min-w-0 border-line lg:min-h-0 lg:overflow-y-auto lg:border-l", !reading && "max-lg:hidden")}>
              {reading && (
                <button
                  onClick={() => {
                    setSelected(null);
                    setWriting(false);
                  }}
                  className="flex h-12 w-full items-center gap-1.5 border-b border-line px-4 text-[14px] font-medium text-muted lg:hidden"
                >
                  <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 18l-6-6 6-6" /></svg>
                  Back
                </button>
              )}
              {writing ? (
                <Compose onDone={() => setWriting(false)} />
              ) : !current ? (
                <p className="hidden h-full place-items-center text-[14px] text-muted lg:grid">Pick an email to read it.</p>
              ) : current.gmailId ? (
                <GmailMessage key={current.id} row={current} gmailId={current.gmailId} />
              ) : (
                <OwnEmail key={current.id} id={current.id} />
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function ListRow({ row, on, onOpen }: { row: Row; on: boolean; onOpen: () => void }) {
  return (
    <li className="border-b border-line/70 last:border-0">
      <button onClick={onOpen} aria-current={on || undefined} className={cx("flex w-full gap-3 px-4 py-3.5 text-left transition-colors", on ? "bg-brand-tint/60" : "hover:bg-ink/[0.025]")}>
        <CompanyAvatar name={row.name} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-[15px]">
            <span className={cx("truncate", row.unread ? "font-semibold" : "font-medium")}>{row.name}</span>
            {row.badge && <Badge variant={row.badge.badge} className="!h-5 shrink-0 !px-2 !text-[12px]">{row.badge.text}</Badge>}
            {row.unread && <span className="size-1.5 shrink-0 rounded-full bg-brand"><span className="sr-only">Unread</span></span>}
            {row.when && <span className="tabular ml-auto shrink-0 text-[13px] text-muted">{timeAgo(row.when)}</span>}
          </span>
          <span className="mt-0.5 block truncate text-[14.5px] text-ink-soft">{row.subject || "(no subject)"}</span>
          <span className="block truncate text-[14px] text-muted">{row.preview}</span>
        </span>
      </button>
    </li>
  );
}

function Skeleton() {
  return (
    <div role="status" aria-label="Loading emails">
      {[70, 55, 80, 60, 72].map((w) => (
        <div key={w} className="flex animate-pulse gap-3 border-b border-line/70 px-4 py-4 motion-reduce:animate-none">
          <span className="size-9 shrink-0 rounded-[10px] bg-paper" />
          <span className="flex-1 space-y-2.5 pt-1">
            <span className="block h-2.5 w-24 rounded-full bg-paper" />
            <span className="block h-2.5 rounded-full bg-paper" style={{ width: `${w}%` }} />
          </span>
        </div>
      ))}
    </div>
  );
}

function GmailPrompt({ canRead, canSend }: { canRead: boolean; canSend: boolean }) {
  const connect = useConnectGmail();
  const sorting = useInboxSorting();
  const error = connect.error ?? sorting.error;
  const busy = connect.isPending || sorting.isPending;
  return (
    <div className="grid place-items-center px-6 py-16 text-center lg:col-span-2">
      <div className="max-w-[340px]">
        <span className="chip mx-auto grid size-14 place-items-center rounded-2xl"><GmailMark className="size-7" /></span>
        <h2 className="mt-5 text-[17px] font-semibold tracking-[-0.01em]">{canRead ? "Reply sorting is off" : canSend ? "Let Joblessly read replies" : "Connect your Gmail"}</h2>
        <p className="mt-1.5 text-[14px] text-muted">
          {!INBOX_ACCESS ? "Send from your own address. Replies come to your Gmail." : canRead ? "Turn it on to see company replies and job alerts here." : canSend ? "You can send already. Allow inbox access to see company replies here." : "Send from your own address and see company replies here."}
        </p>
        <Button className="mt-5 !h-11 !px-6" disabled={busy} onClick={() => (canRead ? sorting.mutate(true) : connect.mutate())}>
          {busy ? "One moment…" : canRead ? "Turn on" : canSend ? "Allow inbox access" : "Connect Gmail"}
        </Button>
        <p className="mt-3 text-[12.5px] text-muted">Nothing is sent until you press Send.</p>
        {error && <p role="alert" className="mt-3 text-[13px] font-medium">{error.message}</p>}
      </div>
    </div>
  );
}

function PaneHeader({ name, title, meta, actions }: { name: string; title: string; meta: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start gap-3">
      <CompanyAvatar name={name} className="!size-10" />
      <div className="min-w-0 flex-1 basis-52">
        <h2 className="text-[19px] font-semibold leading-snug tracking-[-0.015em] text-balance">{title || "(no subject)"}</h2>
        <p className="mt-1 text-[14px] text-muted [overflow-wrap:anywhere]">{meta}</p>
      </div>
      {actions}
    </div>
  );
}

const OutArrow = () => (
  <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M7 17 17 7M8 7h9v9" /></svg>
);
const outline = "chip inline-flex items-center gap-1.5 rounded-[10px] font-medium";
function OpenInGmail({ threadId }: { threadId: string }) {
  return (
    <a href={`https://mail.google.com/mail/u/0/#all/${threadId}`} target="_blank" rel="noreferrer" className={cx(outline, "h-8 px-3 text-[12.5px]")}>
      Open in Gmail <OutArrow />
    </a>
  );
}

function GmailMessage({ row, gmailId }: { row: Row; gmailId: string }) {
  const mail = useQuery({ queryKey: ["inbox", "mail", "message", gmailId], staleTime: 10 * 60_000, queryFn: () => api<FullMail>(`/api/inbox/mail/${gmailId}`) });
  const [replying, setReplying] = useState(false);
  const [body, setBody] = useState("");
  const send = useMutation({
    mutationFn: () => api<{ to: string }>(`/api/inbox/mail/${gmailId}/reply`, { method: "POST", json: { body } }),
    onSuccess: () => {
      setBody("");
      setReplying(false);
    },
  });
  const m = mail.data;
  const companyId = row.reply?.companyId;

  return (
    <article className="flex min-h-full flex-col p-5 md:p-7">
      <PaneHeader
        name={row.name}
        title={row.subject}
        meta={
          <>
            {m?.from ?? row.name}
            {row.when && <>, {new Date(row.when).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</>}
          </>
        }
        actions={m && <OpenInGmail threadId={m.threadId} />}
      />
      <div className="mt-7 flex-1 text-[16px] leading-[1.7] text-ink-soft [overflow-wrap:anywhere]">
        {mail.error ? (
          <>
            <p className="font-medium text-ink" role="alert">{mail.error.message}</p>
            <p className="mt-3">{row.preview}</p>
          </>
        ) : m ? (
          m.html ? <MailFrame html={m.html} text={m.text} /> : m.text ? <MailBody text={m.text} /> : <p className="text-muted">This email has no text.</p>
        ) : (
          <p className="text-muted">Opening…</p>
        )}
      </div>

      {replying && (
        <form
          className="mt-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (body.trim()) send.mutate();
          }}
        >
          <label className="sr-only" htmlFor="reply">Your reply</label>
          <textarea id="reply" autoFocus rows={6} className={cx(textareaCls, "max-lg:!text-[16px]")} placeholder="Write a reply" value={body} onChange={(e) => setBody(e.target.value)} />
          <div className="mt-3 flex gap-2">
            <Button type="submit" disabled={send.isPending || !body.trim()}>{send.isPending ? "Sending…" : "Send reply"}</Button>
            <Button type="button" tone="ghost" onClick={() => setReplying(false)}>Cancel</Button>
          </div>
          {send.error && <p className="mt-2 text-[13px] font-medium" role="alert">{send.error.message}</p>}
        </form>
      )}
      {!replying && (
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <Button disabled={!m} onClick={() => setReplying(true)}>Reply</Button>
          {companyId && <Link href={`/app/companies/${companyId}`} className={cx(outline, "h-10 px-4 text-[14px]")}>Open company</Link>}
          {send.data && <span className="text-[13px] font-medium text-good" role="status">Sent to {send.data.to}</span>}
          {row.reply && <LabelPicker m={row.reply} />}
        </div>
      )}
    </article>
  );
}

function LabelPicker({ m }: { m: Jsonify<InboxRow> }) {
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
  const current = `${m.category}:${m.outcome ?? ""}`;
  return (
    <label className="ml-auto flex items-center gap-2 text-[13px] text-muted">
      Label
      <select value={LABELS.some(([v]) => v === current) ? current : ""} disabled={fix.isPending} onChange={(e) => e.target.value && fix.mutate(e.target.value)} className="chip h-9 cursor-pointer rounded-[10px] px-2.5 text-[13px]">
        <option value="" disabled>Choose</option>
        {LABELS.map(([v, t]) => (
          <option key={v} value={v}>{t}</option>
        ))}
      </select>
    </label>
  );
}

function OwnEmail({ id }: { id: string }) {
  const { data: email, error } = useEmail(id);
  if (error) return <p className="p-7 text-[14px] font-medium" role="alert">{error.message}</p>;
  if (!email) return <p className="p-7 text-[14px] text-muted">Opening…</p>;
  if (email.status === "draft" || email.status === "failed") return <EmailEditor key={email.id} email={email} />;
  return (
    <article className="p-5 md:p-7">
      <PaneHeader
        name={email.companyName}
        title={email.subject}
        meta={<>To {email.toAddress}{email.companyId && <> at <TextLink href={`/app/companies/${email.companyId}`}>{email.companyName}</TextLink></>}{email.status === "sending" ? ", sending now…" : email.sentAt && <>, {timeAgo(email.sentAt)}</>}</>}
        actions={email.gmailThreadId && <OpenInGmail threadId={email.gmailThreadId} />}
      />
      <p className="mt-6 max-w-[68ch] whitespace-pre-wrap text-[16px] leading-[1.7] text-ink-soft [overflow-wrap:anywhere]">{email.body}</p>
    </article>
  );
}

function EmailEditor({ email }: { email: Jsonify<EmailDetail> }) {
  const qc = useQueryClient();
  const gmail = useGmail();
  const connect = useConnectGmail();
  const resumeFile = useProfile().data?.resumeFile ?? null;
  const [value, setValue] = useState({ toAddress: email.toAddress, subject: email.subject, body: email.body });
  const [attach, setAttach] = useState(true);
  const [errors, setErrors] = useState<Partial<Record<keyof typeof value, string>>>({});
  const [saved, setSaved] = useState(false);
  const dirty = value.toAddress !== email.toAddress || value.subject !== email.subject || value.body !== email.body;

  const refresh = () => {
    qc.invalidateQueries({ queryKey: keys.email(email.id) });
    qc.invalidateQueries({ queryKey: keys.emails });
    if (email.companyId) qc.invalidateQueries({ queryKey: keys.company(email.companyId) });
  };
  const check = () => {
    const r = sendInput.safeParse(value);
    if (r.success) return setErrors({}), true;
    const next: typeof errors = {};
    for (const i of r.error.issues) next[i.path[0] as keyof typeof value] ??= i.message;
    setErrors(next);
    return false;
  };
  const write = (json: typeof value) => api(`/api/emails/${email.id}`, { method: "PATCH", json });
  const save = useMutation({
    mutationFn: () => write(value),
    onSuccess: () => {
      setSaved(true);
      refresh();
    },
  });
  const send = useMutation({
    mutationFn: async () => {
      if (dirty) await write(value);
      return api(`/api/emails/${email.id}/send`, { method: "POST", json: { ...value, attachResume: attach && resumeFile !== null } });
    },
    onSuccess: () => {
      refresh();
      qc.invalidateQueries({ queryKey: keys.usage });
    },
  });
  const sendError = send.error instanceof ApiError ? send.error : send.error ? new ApiError("Sending failed. Try again.", 500) : null;

  // Opening another email closes this one, so keep whatever was typed.
  const unsaved = useRef<() => void>(() => undefined);
  useEffect(() => {
    unsaved.current = () => {
      if (dirty && send.isIdle && !save.isPending && sendInput.safeParse(value).success) void write(value).then(refresh, () => undefined);
    };
  });
  useEffect(() => () => unsaved.current(), []);

  if (send.isSuccess)
    return (
      <div className="p-5 md:p-7" role="status">
        <h2 className="text-[16px] font-semibold">Sending from your Gmail</h2>
        <p className="mt-1 text-[14px] text-muted">It moves to Sent, and the company moves to Awaiting.</p>
      </div>
    );

  const field = (name: keyof typeof value) => ({
    id: name,
    value: value[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setSaved(false);
      setValue((v) => ({ ...v, [name]: e.target.value }));
    },
  });

  return (
    <form
      className="space-y-4 p-5 md:p-7 lg:flex lg:h-full lg:min-h-[580px] lg:flex-col"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (check()) send.mutate();
      }}
    >
      <PaneHeader name={email.companyName} title={email.companyName} meta={<TextLink href={`/app/companies/${email.companyId}`}>Open company</TextLink>} />
      {email.status === "failed" && email.error && (
        <p className="tile rounded-xl px-4 py-3 text-[13.5px]" role="alert"><span className="font-medium">This email wasn&rsquo;t sent.</span> {email.error}</p>
      )}
      <div>
        <Label htmlFor="toAddress">To</Label>
        <input className={inputCls} type="email" {...field("toAddress")} />
        <FieldError>{errors.toAddress}</FieldError>
      </div>
      <div>
        <Label htmlFor="subject">Subject</Label>
        <input className={inputCls} {...field("subject")} />
        <FieldError>{errors.subject}</FieldError>
      </div>
      <div className="lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
        <Label htmlFor="body">Email</Label>
        <textarea rows={11} className={cx(textareaCls, "!text-[16px] leading-relaxed lg:min-h-0 lg:flex-1 lg:resize-none")} {...field("body")} />
        <FieldError>{errors.body}</FieldError>
      </div>
      <AttachResume file={resumeFile} checked={attach} onChange={setAttach} />
      {sendError && (
        <p className="text-[14px] font-medium" role="alert">
          {sendError.message}{" "}
          {sendError.code === "quota_exceeded" && <TextLink href="/app/billing">See plans</TextLink>}
          {sendError.code === "no_resume" && <TextLink href="/app/settings">Go to Profile</TextLink>}
        </p>
      )}
      <FieldError>{save.error?.message ?? connect.error?.message}</FieldError>
      <div className="flex flex-wrap items-center gap-2">
        {gmail.data && !gmail.data.canSend ? (
          <Button type="button" disabled={connect.isPending} onClick={() => connect.mutate()}>Connect Gmail to send</Button>
        ) : (
          <Button type="submit" disabled={send.isPending}>{send.isPending ? "Sending…" : "Send from Gmail"}</Button>
        )}
        <Button type="button" tone="outline" disabled={!dirty || save.isPending || send.isPending} onClick={() => check() && save.mutate()}>{save.isPending ? "Saving…" : "Save draft"}</Button>
        {saved && !dirty && <span className="text-[13px] text-muted" role="status">Saved</span>}
      </div>
    </form>
  );
}

function Compose({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient();
  const [v, setV] = useState({ to: "", subject: "", body: "" });
  const send = useMutation({
    mutationFn: () => api<{ to: string }>("/api/inbox/mail/send", { method: "POST", json: v }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.emails });
      qc.invalidateQueries({ queryKey: keys.sent });
    },
    onError: () => qc.invalidateQueries({ queryKey: keys.gmail }),
  });
  if (send.data)
    return (
      <div className="p-5 md:p-7" role="status">
        <h2 className="text-[16px] font-semibold">Sent to {send.data.to}</h2>
        <Button tone="outline" size="sm" className="mt-4" onClick={onDone}>Done</Button>
      </div>
    );
  const field = (name: keyof typeof v) => ({ id: `new-${name}`, required: true, value: v[name], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV((p) => ({ ...p, [name]: e.target.value })) });
  return (
    <form
      className="space-y-4 p-5 md:p-7 lg:flex lg:h-full lg:min-h-[580px] lg:flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        send.mutate();
      }}
    >
      <h2 className="text-[16px] font-semibold tracking-[-0.01em]">New email</h2>
      <div>
        <Label htmlFor="new-to">To</Label>
        <input type="email" className={inputCls} placeholder="name@company.com" {...field("to")} />
      </div>
      <div>
        <Label htmlFor="new-subject">Subject</Label>
        <input maxLength={200} className={inputCls} {...field("subject")} />
      </div>
      <div className="lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
        <Label htmlFor="new-body">Email</Label>
        <textarea rows={11} className={cx(textareaCls, "!text-[16px] leading-relaxed lg:min-h-0 lg:flex-1 lg:resize-none")} {...field("body")} />
      </div>
      {send.error && <p className="text-[13px] font-medium" role="alert">{send.error.message}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={send.isPending}>{send.isPending ? "Sending…" : "Send"}</Button>
        <Button type="button" tone="ghost" onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}

export function AttachResume({ file, checked, onChange }: { file: { name: string } | null; checked: boolean; onChange: (v: boolean) => void }) {
  if (!file)
    return (
      <p className="text-[13px] text-muted">
        <TextLink href="/app/settings">Upload your resume</TextLink> to attach it to emails.
      </p>
    );
  return (
    <label className="tile flex cursor-pointer items-center gap-3 rounded-xl px-4 py-3 text-[14px]">
      <input type="checkbox" className="size-4 accent-[var(--color-brand)]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="min-w-0 flex-1">
        <span className="font-medium">Attach my resume</span>
        <span className="block truncate text-[13px] text-muted">{file.name}</span>
      </span>
    </label>
  );
}
