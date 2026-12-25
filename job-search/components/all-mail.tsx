"use client";

import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { useState, useSyncExternalStore } from "react";
import { api, type Jsonify } from "@/lib/client/api";
import type { listMail, openMail } from "@/server/modules/inbox/mailbox.service";
import { decodeEntities, timeAgo } from "./format";
import { BrandLoader } from "./brand-loader";
import { Button, Label, cx, inputCls, textareaCls } from "./ui";

type MailPage = Jsonify<Awaited<ReturnType<typeof listMail>>>;
type MailItem = MailPage["items"][number];
type FullMail = Jsonify<Awaited<ReturnType<typeof openMail>>>;

const CHOICE_KEY = "joblessly.allMail";
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

function readChoice() {
  try {
    return localStorage.getItem(CHOICE_KEY);
  } catch {
    return null;
  }
}

function useAllMailChoice() {
  const choice = useSyncExternalStore(subscribe, readChoice, () => null);
  const setChoice = (v: "yes" | "no") => {
    try {
      localStorage.setItem(CHOICE_KEY, v);
    } catch {}
    listeners.forEach((l) => l());
  };
  return [choice, setChoice] as const;
}

export function AllMail({ onLeave }: { onLeave: () => void }) {
  const [choice, setChoice] = useAllMailChoice();
  const leave = () => {
    setChoice("no");
    onLeave();
  };
  if (choice !== "yes") {
    return (
      <div className="px-6 pt-8 pb-12 text-center">
        <p className="text-[16px] font-semibold">See all your email here?</p>
        <p className="mx-auto mt-1.5 max-w-md text-[14px] text-muted">
          Read and reply to any email in your Gmail inbox without leaving Joblessly. It&rsquo;s loaded live from Gmail and never saved here.
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Button type="button" size="sm" onClick={() => setChoice("yes")}>Yes, show my email</Button>
          <Button type="button" size="sm" tone="ghost" onClick={leave}>Not now</Button>
        </div>
      </div>
    );
  }
  return <Mailbox onHide={leave} />;
}

function Mailbox({ onHide }: { onHide: () => void }) {
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [composing, setComposing] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const mail = useInfiniteQuery({
    queryKey: ["inbox", "mail", search],
    initialPageParam: "",
    queryFn: ({ pageParam }) => api<MailPage>(`/api/inbox/mail?${new URLSearchParams({ q: search, page: pageParam })}`),
    getNextPageParam: (last) => last.nextPageToken ?? undefined,
  });
  const items = mail.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div className="px-3 pb-3">
      <div className="flex flex-wrap items-center gap-2 pb-3">
        <form
          role="search"
          className="flex min-w-0 flex-1 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setOpenId(null);
            setSearch(draft.trim());
          }}
        >
          <label className="sr-only" htmlFor="mail-search">Search your email</label>
          <input id="mail-search" type="search" className={cx(inputCls, "h-9 min-w-0 flex-1 text-[14px]")} placeholder="Search your email" value={draft} onChange={(e) => setDraft(e.target.value)} />
          <Button type="submit" tone="outline" size="sm">Search</Button>
        </form>
        <Button type="button" size="sm" onClick={() => setComposing((v) => !v)} aria-expanded={composing}>
          {composing ? "Close" : "Write email"}
        </Button>
        <Button type="button" size="sm" tone="ghost" onClick={onHide}>Hide all mail</Button>
      </div>

      {composing && <Compose onDone={() => setComposing(false)} />}

      {mail.isLoading && <BrandLoader className="min-h-[260px]" />}
      {mail.error && <p className="px-3 py-6 text-[14px] font-medium text-brand" role="alert">{mail.error.message}</p>}
      {mail.data && items.length === 0 && (
        <p className="px-6 py-14 text-center text-[14px] text-muted">{search ? `Nothing matches “${search}”.` : "Your inbox is empty."}</p>
      )}

      <ul className="space-y-2">
        {items.map((m) => (
          <MailRow key={m.id} m={m} open={openId === m.id} onToggle={() => setOpenId(openId === m.id ? null : m.id)} />
        ))}
      </ul>

      {mail.hasNextPage && (
        <div className="pt-3 text-center">
          <Button type="button" tone="outline" size="sm" disabled={mail.isFetchingNextPage} onClick={() => mail.fetchNextPage()}>
            {mail.isFetchingNextPage ? "Loading…" : "Load more"}
          </Button>
        </div>
      )}
    </div>
  );
}

function MailRow({ m, open, onToggle }: { m: MailItem; open: boolean; onToggle: () => void }) {
  return (
    <li className={cx("tile rounded-xl", open && "outline outline-1 outline-line-strong")}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-start gap-3 rounded-xl px-4 py-3.5 text-left sm:px-5">
        <span aria-hidden className={cx("mt-2 size-2 shrink-0 rounded-full", m.unread ? "bg-brand" : "bg-transparent")} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-[14px]">
            <span className={cx("truncate", m.unread ? "font-semibold" : "font-medium")}>{m.from}</span>
            <span className="tabular ml-auto shrink-0 text-[12px] text-muted">{timeAgo(m.receivedAt)}</span>
          </span>
          <span className={cx("mt-0.5 block truncate text-[14px]", m.unread ? "text-ink" : "text-ink-soft")}>{decodeEntities(m.subject) || "(no subject)"}</span>
          {!open && <span className="line-clamp-1 text-[13px] text-muted">{decodeEntities(m.snippet)}</span>}
        </span>
      </button>
      {open && <Reader id={m.id} />}
    </li>
  );
}

function Reader({ id }: { id: string }) {
  const mail = useQuery({ queryKey: ["inbox", "mail", "message", id], queryFn: () => api<FullMail>(`/api/inbox/mail/${id}`) });
  const [reply, setReply] = useState("");
  const send = useMutation({
    mutationFn: () => api<{ to: string }>(`/api/inbox/mail/${id}/reply`, { method: "POST", json: { body: reply } }),
    onSuccess: () => setReply(""),
  });

  if (mail.isLoading) return <p className="px-5 pb-4 text-[13px] text-muted">Opening…</p>;
  if (mail.error || !mail.data) return <p className="px-5 pb-4 text-[13px] font-medium text-brand" role="alert">{mail.error?.message ?? "Couldn't open this email."}</p>;
  const m = mail.data;

  return (
    <div className="border-t border-line px-4 pt-3 pb-4 sm:px-5">
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-[12px] text-muted">
        <dt>From</dt>
        <dd className="truncate text-ink-soft">{m.from}</dd>
        <dt>To</dt>
        <dd className="truncate text-ink-soft">{m.to}</dd>
        {m.cc && (
          <>
            <dt>Cc</dt>
            <dd className="truncate text-ink-soft">{m.cc}</dd>
          </>
        )}
        <dt>Date</dt>
        <dd className="text-ink-soft">{new Date(m.receivedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</dd>
      </dl>
      <div className="mt-3 max-h-[28rem] overflow-y-auto rounded-[10px] bg-sheet p-3 text-[14px] leading-relaxed break-words whitespace-pre-wrap">{m.text || "(This email has no text.)"}</div>

      <form
        className="mt-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (reply.trim()) send.mutate();
        }}
      >
        <label className="sr-only" htmlFor={`reply-${id}`}>Your reply</label>
        <textarea id={`reply-${id}`} className={cx(textareaCls, "min-h-28 text-[14px]")} placeholder="Write a reply" value={reply} onChange={(e) => setReply(e.target.value)} />
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Button type="submit" size="sm" disabled={send.isPending || !reply.trim()}>{send.isPending ? "Sending…" : "Send reply"}</Button>
          <a href={`https://mail.google.com/mail/u/0/#all/${m.threadId}`} target="_blank" rel="noreferrer" className="text-[13px] font-medium text-brand hover:underline">Open in Gmail</a>
          {send.data && !send.isPending && <span className="text-[13px] font-semibold text-good" role="status">Sent to {send.data.to}</span>}
        </div>
        {send.error && <p className="mt-2 text-[13px] font-semibold" role="alert">{send.error.message}</p>}
      </form>
    </div>
  );
}

function Compose({ onDone }: { onDone: () => void }) {
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const send = useMutation({
    mutationFn: () => api<{ to: string }>("/api/inbox/mail/send", { method: "POST", json: { to, subject, body } }),
    onSuccess: () => {
      setTo("");
      setSubject("");
      setBody("");
    },
  });

  return (
    <form
      className="tile mb-3 space-y-3 rounded-xl p-4 sm:p-5"
      aria-label="New email"
      onSubmit={(e) => {
        e.preventDefault();
        send.mutate();
      }}
    >
      <div>
        <Label htmlFor="compose-to">To</Label>
        <input id="compose-to" type="email" required className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} placeholder="name@company.com" />
      </div>
      <div>
        <Label htmlFor="compose-subject">Subject</Label>
        <input id="compose-subject" required maxLength={200} className={inputCls} value={subject} onChange={(e) => setSubject(e.target.value)} />
      </div>
      <div>
        <Label htmlFor="compose-body">Email</Label>
        <textarea id="compose-body" required className={cx(textareaCls, "min-h-40 text-[14px]")} value={body} onChange={(e) => setBody(e.target.value)} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={send.isPending}>{send.isPending ? "Sending…" : "Send"}</Button>
        <Button type="button" size="sm" tone="ghost" onClick={onDone}>Cancel</Button>
        {send.data && !send.isPending && <span className="text-[13px] font-semibold text-good" role="status">Sent to {send.data.to}</span>}
      </div>
      {send.error && <p className="text-[13px] font-semibold" role="alert">{send.error.message}</p>}
    </form>
  );
}
