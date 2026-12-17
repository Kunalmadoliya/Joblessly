"use client";

import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  createColumnHelper,
  createSortedRowModel,
  flexRender,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  tableFeatures,
  useTable,
  type SortingState,
} from "@tanstack/react-table";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import type { CompanyDetail } from "@/lib/data";
import { api, ApiError, type Jsonify } from "@/lib/client/api";
import { runAndWait } from "@/lib/client/runs";
import { keys, useCallbackAction, useCallbacks, useCompany, useGmail, useMoveEntry, useWebSearch } from "@/lib/client/queries";
import { sendInput } from "@/lib/validators";
import { CALLBACK_CHOICES, clock, formatPhone, timeAgo, timeUntil } from "./format";
import { GoogleLinks } from "./google-links";
import { Badge, Button, Card, FieldError, Label, STATUS_UI, cx, inputCls, textareaCls } from "./ui";

type Contact = Jsonify<CompanyDetail["contacts"][number]>;
type Status = keyof typeof STATUS_UI;

export function CompanyView() {
  const { id } = useParams<{ id: string }>();
  const { data, error, isLoading } = useCompany(id);
  const [composeTo, setComposeTo] = useState<string | null>(null);

  if (isLoading) return <p className="display text-[40px] text-line-strong">Loading…</p>;
  if (error || !data) return <p className="font-semibold">{error?.message ?? "Not found."}</p>;
  const { company, contacts, entry, emails, history } = data;
  const reading = company.crawlStatus === "crawling" || company.crawlStatus === "pending";
  const phones = contacts.filter((c) => c.kind === "phone").sort((a, b) => phoneRank(a.value) - phoneRank(b.value) || b.confidence - a.confidence);
  const mails = contacts.filter((c) => c.kind === "email");
  const phone = phones[0];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="stagger flex min-w-0 flex-col gap-3">
      <Card className="p-6 md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="display text-[clamp(2.4rem,5vw,4.2rem)]">{company.name}</h1>
            <a href={`https://${company.domain}`} target="_blank" rel="noreferrer" className="mt-2 inline-block text-[15px] text-muted underline-offset-4 hover:underline">
              {company.domain}
            </a>
          </div>
          {entry && <Badge variant={STATUS_UI[entry.status].badge} className="h-8 px-3.5 text-[13px]">{STATUS_UI[entry.status].label}</Badge>}
        </div>
        {reading ? (
          <p className="mt-6 text-[16px] text-muted">Reading the website now. Contacts and the brief appear here as soon as they&rsquo;re ready.</p>
        ) : company.summary ? (
          <>
            <p className="mt-6 max-w-[68ch] text-[17px] leading-relaxed">{company.summary}</p>
            <dl className="mt-6 grid gap-4 border-t border-line pt-5 text-[14px] sm:grid-cols-3">
              <div><dt className="text-muted">Industry</dt><dd className="mt-0.5 font-semibold">{company.industry}</dd></div>
              <div><dt className="text-muted">Size</dt><dd className="mt-0.5 font-semibold">{company.sizeHint}</dd></div>
              {company.hiringRoles.length > 0 && <div><dt className="text-muted">Likely hiring</dt><dd className="mt-0.5 font-semibold">{company.hiringRoles.join(", ")}</dd></div>}
            </dl>
          </>
        ) : (
          <p className="mt-6 text-[16px] text-muted">No brief yet. Add an OpenAI key on the server to get one for every company.</p>
        )}
        {phone && (
          <a href={`tel:${phone.value}`} className="tabular mt-7 inline-flex h-12 items-center gap-2 rounded-full bg-ink px-6 text-[15px] font-semibold text-sheet hover:bg-ink-soft">
            Call {formatPhone(phone.value)}
          </a>
        )}
      </Card>

      <Card className="p-6 md:p-8">
        <h2 className="display text-[32px]">Phone numbers</h2>
        <p className="mt-2 text-[14px] text-muted">Mobiles first. After the call, log how it went on the right.</p>
        <PhoneList rows={phones} reading={reading} />
      </Card>

      <Card className="p-6 md:p-8">
        <h2 className="display text-[32px]">Emails</h2>
        <p className="mt-2 text-[14px] text-muted">Higher score means more likely to reach someone who hires.</p>
        <ContactsTable rows={mails} onEmail={setComposeTo} />
        {!reading && <MoreContacts companyId={company.id} name={company.name} domain={company.domain} />}
      </Card>

      {composeTo !== null && <Composer key={composeTo} companyId={company.id} to={composeTo} onClose={() => setComposeTo(null)} />}

      {emails.length > 0 && (
        <Card className="p-6 md:p-8">
          <h2 className="display text-[32px]">Sent emails</h2>
          <ul className="mt-4 divide-y divide-line text-[14px]">
            {emails.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 py-3">
                <span className="min-w-0 truncate">
                  <span className="font-semibold">{e.subject}</span> <span className="text-muted">to {e.toAddress}</span>
                  {e.error && <span className="block text-[13px] font-semibold">{e.error}</span>}
                </span>
                <Badge variant={e.status === "sent" ? "solid" : e.status === "failed" ? "strike" : "soft"}>
                  {e.status === "sent" && e.sentAt ? `Sent ${timeAgo(e.sentAt)}` : e.status === "sending" ? "Sending…" : e.status === "failed" ? "Not sent" : "Draft"}
                </Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}
      </div>
      <div className="flex flex-col gap-3 lg:sticky lg:top-20">
        {entry && <StatusTile entryId={entry.id} status={entry.status} companyId={company.id} />}
        {entry && <CallLog entryId={entry.id} companyId={company.id} history={history} />}
      </div>
    </div>
  );
}

function phoneKind(v: string) {
  if (/^\+91[6-9]\d{9}$/.test(v)) return "Mobile";
  if (/^\+91(1800|1860)/.test(v)) return "Toll-free";
  if (v.startsWith("+91")) return "Office line";
  return "International";
}
const phoneRank = (v: string) => ({ Mobile: 0, "Office line": 1, "Toll-free": 2, International: 3 })[phoneKind(v)];

function PhoneList({ rows, reading }: { rows: Contact[]; reading: boolean }) {
  if (rows.length === 0)
    return <p className="mt-5 text-[15px] text-muted">{reading ? "Looking for numbers on the website…" : "The website lists no phone number. Use “Search the web” or the Google links below the emails."}</p>;
  return (
    <ul className="mt-5 divide-y divide-line border-y border-line">
      {rows.map((r) => {
        const kind = phoneKind(r.value);
        return (
          <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5">
            <div className="min-w-0 flex-1">
              <p className="tabular text-[17px] font-semibold">{formatPhone(r.value)}</p>
              <p className="text-[13px] text-muted">
                <span className={cx("font-semibold", kind === "Mobile" && "text-brand")}>{kind}</span>
                {r.label ? `, ${r.label}` : ""}
                {r.source === "web" ? ", found on the web" : r.source === "import" ? ", from your import" : ""}
              </p>
            </div>
            <a href={`tel:${r.value}`} className="flex h-10 items-center rounded-full bg-brand px-5 text-[14px] font-semibold text-on-brand hover:bg-brand-soft">
              Call
            </a>
          </li>
        );
      })}
    </ul>
  );
}

function MoreContacts({ companyId, name, domain }: { companyId: string; name: string; domain: string }) {
  const web = useWebSearch(companyId);
  return (
    <div className="mt-6 rounded-[20px] bg-paper p-5">
      <p className="font-semibold">Need more contacts?</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button className="h-10" disabled={web.isPending} onClick={() => web.mutate()}>
          {web.isPending ? "Searching the web…" : "Search the web"}
        </Button>
        {web.data && (
          <span className="text-[14px]" role="status">
            {web.data.found === 0 ? "Nothing new found. Try Google below." : `Added ${web.data.found} contact${web.data.found === 1 ? "" : "s"} from the web.`}
          </span>
        )}
      </div>
      <FieldError>{web.error?.message}</FieldError>
      <GoogleLinks company={name} domain={domain} className="mt-4" />
    </div>
  );
}

function StatusTile({ entryId, status, companyId }: { entryId: string; status: Status; companyId: string }) {
  const move = useMoveEntry();
  const qc = useQueryClient();
  return (
    <Card variant="soft" className="p-6 md:p-8">
      <h2 className="text-[15px] font-semibold text-muted">Where this stands</h2>
      <div className="mt-4 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Status">
        {(Object.keys(STATUS_UI) as Status[]).map((s) => (
          <button
            key={s}
            role="radio"
            aria-checked={status === s}
            onClick={() => move.mutate({ id: entryId, status: s }, { onSettled: () => qc.invalidateQueries({ queryKey: keys.company(companyId) }) })}
            className={cx("h-11 rounded-full text-[14px] font-semibold transition-colors", status === s ? "bg-ink text-sheet" : "bg-sheet hover:bg-line")}
          >
            {STATUS_UI[s].label}
          </button>
        ))}
      </div>
      <p className="mt-4 text-[13px] text-muted">Sending an email moves it to Awaiting. A sorted reply moves it for you.</p>
    </Card>
  );
}

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic },
});
const col = createColumnHelper<typeof features, Contact>();

function ContactsTable({ rows, onEmail }: { rows: Contact[]; onEmail: (to: string) => void }) {
  const [sorting, setSorting] = useState<SortingState>([{ id: "confidence", desc: true }]);
  const table = useTable({
    features,
    data: rows,
    columns: col.columns([
      col.accessor("value", {
        header: "Contact",
        cell: (c) => {
          const r = c.row.original;
          return <span className="tabular font-semibold text-ink">{r.kind === "phone" ? <a href={`tel:${r.value}`}>{formatPhone(r.value)}</a> : r.value}</span>;
        },
      }),
      col.accessor("label", { header: "Type", cell: (c) => c.getValue() ?? (c.row.original.kind === "phone" ? "Phone" : "Email") }),
      col.accessor("source", {
        header: "Where from",
        cell: (c) => {
          const r = c.row.original;
          if (r.source === "pattern") return "Guessed, mail server found";
          if (r.source === "import") return "Your import";
          if (r.source === "web" && r.sourceUrl) return <a className="block max-w-[220px] truncate underline-offset-4 hover:underline" href={r.sourceUrl} target="_blank" rel="noreferrer" title={r.sourceUrl}>Web: {new URL(r.sourceUrl).hostname.replace(/^www\./, "")}</a>;
          if (!r.sourceUrl) return "Website";
          const path = new URL(r.sourceUrl).pathname;
          return <a className="block max-w-[220px] truncate underline-offset-4 hover:underline" href={r.sourceUrl} target="_blank" rel="noreferrer" title={r.sourceUrl}>{path === "/" ? "Home page" : path}</a>;
        },
      }),
      col.accessor("confidence", { header: "Score", cell: (c) => <span className="tabular font-semibold text-ink">{c.getValue()}</span> }),
      col.display({
        id: "act",
        header: () => <span className="sr-only">Action</span>,
        cell: (c) =>
          c.row.original.kind === "email" ? (
            <button className="h-8 whitespace-nowrap rounded-full border border-line px-3 text-[13px] font-semibold text-ink hover:border-ink" onClick={() => onEmail(c.row.original.value)}>
              Write email
            </button>
          ) : null,
      }),
    ]),
    state: { sorting },
    onSortingChange: setSorting,
  });

  if (rows.length === 0) return <p className="mt-5 text-[15px] text-muted">No emails yet. Search the web below, or try Google.</p>;

  return (
    <div className="mt-5 overflow-x-auto">
      <table className="w-full min-w-[580px] text-left text-[14px]">
        <thead>
          {table.getHeaderGroups().map((hg) => (
            <tr key={hg.id} className="border-b border-line text-[13px] text-muted">
              {hg.headers.map((h) => (
                <th key={h.id} className="whitespace-nowrap py-2.5 pr-4 font-semibold">
                  {h.column.getCanSort() ? (
                    <button onClick={h.column.getToggleSortingHandler()} className="hover:text-ink">
                      {flexRender(h.column.columnDef.header, h.getContext())}
                      {{ asc: " ↑", desc: " ↓" }[h.column.getIsSorted() as string] ?? ""}
                    </button>
                  ) : (
                    flexRender(h.column.columnDef.header, h.getContext())
                  )}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody className="divide-y divide-line">
          {table.getRowModel().rows.map((r) => (
            <tr key={r.id}>
              {r.getAllCells().map((c) => (
                <td key={c.id} className="py-3 pr-4 text-muted">{flexRender(c.column.columnDef.cell, c.getContext())}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Composer({ companyId, to, onClose }: { companyId: string; to: string; onClose: () => void }) {
  const qc = useQueryClient();
  const gmail = useGmail();
  const [draftId, setDraftId] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [instructions, setInstructions] = useState("");
  const [sendError, setSendError] = useState<ApiError | null>(null);

  const form = useForm({
    defaultValues: { toAddress: to, subject: "", body: "" },
    validators: { onSubmit: sendInput },
    onSubmit: async ({ value }) => {
      if (!draftId) return;
      await api(`/api/emails/${draftId}/send`, { method: "POST", json: value });
      setSent(true);
      qc.invalidateQueries({ queryKey: keys.usage });
      qc.invalidateQueries({ queryKey: keys.company(companyId) });
    },
  });

  const draft = useMutation({
    mutationFn: (extra: string) =>
      runAndWait<{ id: string; subject: string; body: string; needsProfile: boolean }>(() =>
        api<{ runId: string }>("/api/v1/outreach/drafts", {
          method: "POST",
          json: { companyId, toAddress: form.getFieldValue("toAddress"), instructions: extra || undefined },
        }),
      ),
    onSuccess: (d) => {
      setDraftId(d.id);
      form.setFieldValue("subject", d.subject);
      form.setFieldValue("body", d.body);
      setNote(d.needsProfile ? "Add your resume in Profile so drafts can mention your real experience." : null);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: keys.usage }),
  });

  if (sent)
    return (
      <Card variant="inverse" className="rise p-6 md:p-8" role="status">
        <h2 className="display text-[36px]">Sending from your Gmail.</h2>
        <p className="mt-3 text-[15px] text-veil">It shows under Emails in a few seconds, and the company moves to Awaiting response.</p>
        <Button tone="inverse" className="mt-6" onClick={onClose}>Done</Button>
      </Card>
    );

  return (
    <Card className="rise p-6 md:p-8">
      <div className="flex items-baseline justify-between">
        <h2 className="display text-[32px]">Write an email</h2>
        <button className="text-[14px] font-semibold text-muted hover:text-ink" onClick={onClose}>Close</button>
      </div>
      <div className="mt-5 flex flex-col gap-2 sm:flex-row">
        <label htmlFor="instr" className="sr-only">Anything the draft should mention</label>
        <input id="instr" className={inputCls} placeholder="Optional: anything to mention, like “I can join in 2 weeks”" value={instructions} onChange={(e) => setInstructions(e.target.value)} />
        <Button tone={draftId ? "outline" : "solid"} className="h-11" disabled={draft.isPending} onClick={() => draft.mutate(instructions)}>
          {draft.isPending ? "Drafting…" : draftId ? "Redraft" : "Draft with AI"}
        </Button>
      </div>
      <FieldError>{draft.error?.message}</FieldError>
      {note && <p className="mt-2 text-[13px] font-semibold">{note}</p>}

      <form
        className="mt-6 space-y-4"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          setSendError(null);
          try {
            await form.handleSubmit();
          } catch (err) {
            setSendError(err instanceof ApiError ? err : new ApiError("Sending failed. Try again.", 500));
          }
        }}
      >
        {(["toAddress", "subject"] as const).map((name) => (
          <form.Field key={name} name={name}>
            {(f) => (
              <div>
                <Label htmlFor={name}>{name === "toAddress" ? "To" : "Subject"}</Label>
                <input id={name} className={inputCls} value={f.state.value} onChange={(e) => f.handleChange(e.target.value)} />
                <FieldError>{f.state.meta.errors[0]?.message}</FieldError>
              </div>
            )}
          </form.Field>
        ))}
        <form.Field name="body">
          {(f) => (
            <div>
              <Label htmlFor="body">Email</Label>
              <textarea id="body" rows={10} className={cx(textareaCls, "leading-relaxed")} value={f.state.value} onChange={(e) => f.handleChange(e.target.value)} />
              <FieldError>{f.state.meta.errors[0]?.message}</FieldError>
            </div>
          )}
        </form.Field>
        {sendError && (
          <p className="text-[14px] font-semibold" role="alert">
            {sendError.message}{" "}
            {sendError.code === "quota_exceeded" && <Link href="/app/billing" className="underline underline-offset-4">See plans</Link>}
            {sendError.code === "gmail_not_connected" && <Link href="/app/settings#gmail" className="underline underline-offset-4">Connect Gmail</Link>}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <form.Subscribe selector={(s) => s.isSubmitting}>
            {(busy) => (
              <Button type="submit" size="lg" disabled={busy || !draftId}>
                {busy ? "Sending…" : "Send from Gmail"}
              </Button>
            )}
          </form.Subscribe>
          {!draftId && <span className="text-[13px] text-muted">Draft first, then edit and send.</span>}
          {gmail.data && !gmail.data.canSend && (
            <span className="text-[13px] text-muted">
              Gmail isn&rsquo;t connected. <Link href="/app/settings#gmail" className="font-semibold text-ink underline underline-offset-4">Connect it</Link>
            </span>
          )}
        </div>
      </form>
    </Card>
  );
}

function CallLog({ entryId, companyId, history }: { entryId: string; companyId: string; history: Jsonify<CompanyDetail["history"]> }) {
  const qc = useQueryClient();
  const callbacks = useCallbacks();
  const cbAction = useCallbackAction();
  const [kind, setKind] = useState<"call" | "note">("call");
  const [noAnswer, setNoAnswer] = useState(false);
  const [callBack, setCallBack] = useState(1);
  const [body, setBody] = useState("");
  const [confirm, setConfirm] = useState<string | null>(null);
  const pending = (callbacks.data ?? []).filter((c) => c.entryId === entryId);

  const add = useMutation({
    mutationFn: () =>
      api<{ ok: boolean; callbackAt: string | null }>(`/api/pipeline/${entryId}/activities`, {
        method: "POST",
        json: {
          kind,
          body: body.trim() || (noAnswer ? "Rang, no one picked up." : ""),
          noAnswer: kind === "call" && noAnswer,
          callBackInMinutes: kind === "call" && noAnswer ? CALLBACK_CHOICES[callBack].minutes() : undefined,
        },
      }),
    onSuccess: (r) => {
      setBody("");
      setNoAnswer(false);
      setConfirm(r.callbackAt ? `Reminder set for ${clock(r.callbackAt)}, ${timeUntil(r.callbackAt)}.` : kind === "call" ? "Call logged." : "Note saved.");
      qc.invalidateQueries({ queryKey: keys.company(companyId) });
      qc.invalidateQueries({ queryKey: keys.pipeline });
      qc.invalidateQueries({ queryKey: keys.callbacks });
    },
  });
  const canSave = kind === "call" ? body.trim().length > 0 || noAnswer : body.trim().length > 0;

  return (
    <Card variant="soft" className="p-6 md:p-8">
      <h2 className="display text-[32px]">Call log</h2>

      {pending.length > 0 && (
        <ul className="mt-4 space-y-2">
          {pending.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 rounded-[14px] border border-ink bg-sheet px-4 py-3">
              <span className="tabular text-[13.5px]">
                Call back {new Date(c.dueAt) <= new Date() ? "now" : `${timeUntil(c.dueAt)}, ${clock(c.dueAt)}`}
              </span>
              <button className="text-[13px] font-semibold text-muted hover:text-ink" onClick={() => cbAction.mutate({ id: c.id, action: "dismiss" })}>
                Cancel
              </button>
            </li>
          ))}
        </ul>
      )}

      <form
        className="mt-5 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          setConfirm(null);
          if (canSave) add.mutate();
        }}
      >
        <div className="flex gap-1 rounded-full bg-sheet p-1" role="radiogroup" aria-label="Entry type">
          {(["call", "note"] as const).map((k) => (
            <button type="button" key={k} role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={cx("h-9 flex-1 rounded-full text-[14px] font-semibold", kind === k ? "bg-ink text-sheet" : "text-muted")}>
              {k === "call" ? "I called" : "Note"}
            </button>
          ))}
        </div>

        {kind === "call" && (
          <label className="flex cursor-pointer items-center gap-3 rounded-[14px] bg-sheet px-4 py-3 text-[14px] font-semibold">
            <input type="checkbox" className="size-4 accent-black" checked={noAnswer} onChange={(e) => setNoAnswer(e.target.checked)} />
            They didn&rsquo;t pick up
          </label>
        )}

        {kind === "call" && noAnswer && (
          <fieldset className="rise">
            <legend className="mb-2 text-[13px] font-semibold">Remind me to call back</legend>
            <div className="flex flex-wrap gap-2">
              {CALLBACK_CHOICES.map((c, i) => (
                <button
                  type="button"
                  key={c.label}
                  aria-pressed={callBack === i}
                  onClick={() => setCallBack(i)}
                  className={cx("h-9 rounded-full px-3.5 text-[13px] font-semibold transition-colors", callBack === i ? "bg-ink text-sheet" : "border border-line-strong bg-sheet hover:border-ink")}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <label htmlFor="log" className="sr-only">What happened</label>
        <textarea
          id="log"
          rows={3}
          className={textareaCls}
          placeholder={kind === "call" ? (noAnswer ? "Optional: what to say next time" : "Spoke to Priya in HR, she asked for my CV") : "Anything to remember"}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <Button type="submit" className="w-full" disabled={add.isPending || !canSave}>
          {kind === "note" ? "Save note" : noAnswer ? `Log and remind ${CALLBACK_CHOICES[callBack].label.toLowerCase()}` : "Log call"}
        </Button>
        <FieldError>{add.error?.message}</FieldError>
        {confirm && <p className="text-[13px] font-semibold" role="status">{confirm}</p>}
      </form>

      <ol className="mt-6 space-y-4 border-t border-line pt-5 text-[14px]">
        {history.length === 0 && <li className="text-muted">Calls, emails, replies and reminders for this company show up here.</li>}
        {history.map((h) => (
          <li key={h.id}>
            <span className="text-[12px] text-muted">{timeAgo(h.createdAt)}</span>
            <p>{h.body}</p>
          </li>
        ))}
      </ol>
    </Card>
  );
}
