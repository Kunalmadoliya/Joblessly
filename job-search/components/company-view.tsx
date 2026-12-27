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
import { useEffect, useId, useRef, useState } from "react";
import type { CompanyDetail } from "@/lib/data";
import { api, ApiError, type Jsonify } from "@/lib/client/api";
import { runAndWait } from "@/lib/client/runs";
import { keys, useCallbackAction, useCallbacks, useCompany, useGmail, useMoveEntry, useProfile, useWebSearch } from "@/lib/client/queries";
import { sendInput } from "@/lib/validators";
import { CALLBACK_CHOICES, clock, formatPhone, timeAgo, timeUntil } from "./format";
import { GoogleLinks } from "./google-links";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { EASE_OUT, Segmented, SPRING } from "./motion";
import { BrandLoader } from "./brand-loader";
import { AttachResume, EMAIL_STATUS } from "./emails";
import { AnchorButton, Badge, Button, Card, Empty, FieldError, Label, PageHeader, Panel, STATUS_UI, TextLink, cx, inputCls, textareaCls } from "./ui";

type Contact = Jsonify<CompanyDetail["contacts"][number]>;
type Status = keyof typeof STATUS_UI;

export function CompanyView() {
  const { id } = useParams<{ id: string }>();
  const { data, error, isLoading } = useCompany(id);
  const [composeTo, setComposeTo] = useState<string | null>(null);

  if (isLoading) return <BrandLoader />;
  if (error || !data)
    return (
      <Panel title="We couldn't open this company">
        <Empty>{error?.message ?? "It may have been removed from your board."} <TextLink href="/app/board">Back to your board</TextLink></Empty>
      </Panel>
    );
  const { company, contacts, entry, emails, history } = data;
  const reading = company.crawlStatus === "crawling" || company.crawlStatus === "pending";
  const phones = contacts.filter((c) => c.kind === "phone").sort((a, b) => phoneRank(a.value) - phoneRank(b.value) || b.confidence - a.confidence);
  const mails = contacts.filter((c) => c.kind === "email");
  const phone = phones[0];

  return (
    <div>
      <PageHeader
        title={company.name}
        description={
          <a href={`https://${company.domain}`} target="_blank" rel="noreferrer" className="underline decoration-line-strong underline-offset-4 hover:text-ink hover:decoration-ink">
            {company.domain}
          </a>
        }
        actions={
          <>
            {entry && <Badge variant={STATUS_UI[entry.status].badge} className="h-8 px-3.5 text-[13px]">{STATUS_UI[entry.status].label}</Badge>}
            {mails[0] && composeTo === null && (
              <Button tone="outline" onClick={() => setComposeTo(mails[0].value)}>Write email</Button>
            )}
            {phone && <AnchorButton href={`tel:${phone.value}`} tone="inverse">Call {formatPhone(phone.value)}</AnchorButton>}
          </>
        }
      />
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-5">
      <Panel title="About">
        {reading ? (
          <Empty className="animate-pulse motion-reduce:animate-none">Reading the website now. Contacts and a short brief appear here as soon as they&rsquo;re ready.</Empty>
        ) : company.summary ? (
          <>
            <p className="max-w-[68ch] text-[16px] leading-relaxed">{company.summary}</p>
            <dl className="mt-5 grid gap-4 border-t border-line pt-5 text-[14px] sm:grid-cols-3">
              <div><dt className="text-muted">Industry</dt><dd className="mt-0.5 font-semibold">{company.industry}</dd></div>
              <div><dt className="text-muted">Size</dt><dd className="mt-0.5 font-semibold">{company.sizeHint}</dd></div>
              {company.hiringRoles.length > 0 && <div><dt className="text-muted">Likely hiring</dt><dd className="mt-0.5 font-semibold">{company.hiringRoles.join(", ")}</dd></div>}
            </dl>
          </>
        ) : (
          <Empty>No brief for this company yet. It&rsquo;s written when the website is read with AI turned on.</Empty>
        )}
      </Panel>

      <Panel title="Phone numbers" description="Mobiles first.">
        <PhoneList rows={phones} reading={reading} domain={company.domain} />
      </Panel>

      <Panel title="Emails" description="Best match for hiring first.">
        <ContactsTable rows={mails} onEmail={setComposeTo} domain={company.domain} />
        {!reading && <MoreContacts companyId={company.id} name={company.name} domain={company.domain} />}
      </Panel>

      <AnimatePresence mode="wait" initial={false}>
        {composeTo !== null && (
          <motion.div
            key={composeTo}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.26, ease: EASE_OUT }}
          >
            <Composer companyId={company.id} to={composeTo} onClose={() => setComposeTo(null)} />
          </motion.div>
        )}
      </AnimatePresence>

      {emails.length > 0 && (
        <Panel title="Your emails" aside={<TextLink href="/app/emails">All emails</TextLink>}>
          <ul className="space-y-2 text-[14px]">
            {emails.map((e) => (
              <li key={e.id}>
                <Link href={`/app/emails?open=${e.id}`} className="tile tile-hover flex items-center justify-between gap-3 rounded-xl px-4 py-3">
                  <span className="min-w-0 truncate">
                    <span className="font-semibold">{e.subject}</span> <span className="text-muted">to {e.toAddress}</span>
                    {e.error && <span className="block truncate text-[13px] text-muted">{e.error}</span>}
                  </span>
                  <Badge variant={EMAIL_STATUS[e.status].badge} className="shrink-0">
                    {e.status === "sent" && e.sentAt ? `Sent ${timeAgo(e.sentAt)}` : EMAIL_STATUS[e.status].label}
                  </Badge>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      </div>
      <div className="flex flex-col gap-5 lg:sticky lg:top-10">
        {entry && <StatusTile entryId={entry.id} status={entry.status} companyId={company.id} />}
        {entry && <CallLog entryId={entry.id} companyId={company.id} history={history} />}
      </div>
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

const onDomain = (url: string | null, domain: string) => {
  if (!url) return false;
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return host === domain || host.endsWith(`.${domain}`);
  } catch {
    return false;
  }
};

const TRUST = {
  Official: { variant: "solid", hint: "Written on the company's own website." },
  Web: { variant: "soft", hint: "Found on another site that names the company. Check before relying on it." },
  Guessed: { variant: "dashed", hint: "A common address like hr@ at their domain. Their mail server exists, but the address isn't published." },
  Yours: { variant: "outline", hint: "You added it." },
} as const;

function trustOf(r: Contact, domain: string): keyof typeof TRUST {
  if (r.source === "import" || r.source === "manual") return "Yours";
  if (r.source === "pattern") return "Guessed";
  if (r.source === "web") return onDomain(r.sourceUrl, domain) ? "Official" : "Web";
  return "Official";
}

function TrustBadge({ r, domain }: { r: Contact; domain: string }) {
  const t = trustOf(r, domain);
  return (
    <span title={TRUST[t].hint}>
      <Badge variant={TRUST[t].variant}>{t}</Badge>
    </span>
  );
}

function ScoreHelp() {
  const id = useId();
  return (
    <>
      <button
        popoverTarget={id}
        aria-label="What the score means"
        className="ml-1.5 inline-grid size-5 place-items-center rounded-full border border-line-strong align-middle text-[11px] font-bold text-muted hover:text-ink"
      >
        i
      </button>
      <div id={id} popover="auto" className="m-auto w-[min(92vw,24rem)] overflow-visible rounded-xl border border-line bg-sheet p-5 text-left text-[14px] font-normal whitespace-normal text-ink shadow-xl backdrop:bg-black/30">
        <p className="font-semibold">What the score means</p>
        <p className="mt-1.5 text-muted">How sure we are that a contact belongs to this company, from 0 to 100. Higher is better. Hiring addresses like hr@ or careers@ score higher.</p>
        <ul className="mt-3 space-y-2">
          {(Object.keys(TRUST) as (keyof typeof TRUST)[]).map((k) => (
            <li key={k} className="flex items-start gap-2.5">
              <Badge variant={TRUST[k].variant} className="w-18 shrink-0 justify-center">{k}</Badge>
              <span className="text-muted">{TRUST[k].hint}</span>
            </li>
          ))}
        </ul>
        <button popoverTarget={id} popoverTargetAction="hide" className="mt-4 text-[13px] font-semibold underline underline-offset-4">Got it</button>
      </div>
    </>
  );
}

function PhoneList({ rows, reading, domain }: { rows: Contact[]; reading: boolean; domain: string }) {
  if (rows.length === 0)
    return <Empty>{reading ? "Looking for numbers on the website…" : "The website lists no phone number. Try “Search the web” or the Google links under Emails."}</Empty>;
  return (
    <ul className="divide-y divide-line border-y border-line">
      {rows.map((r) => {
        const kind = phoneKind(r.value);
        return (
          <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5">
            <div className="min-w-0 flex-1">
              <p className="tabular text-[17px] font-semibold">{formatPhone(r.value)}</p>
              <p className="text-[13px] text-muted">
                <span className={cx("font-semibold", kind === "Mobile" && "text-brand")}>{kind}</span>
                {r.label ? `, ${r.label}` : ""}
                <span className="ml-2 align-middle"><TrustBadge r={r} domain={domain} /></span>
              </p>
            </div>
            <AnchorButton href={`tel:${r.value}`}>Call</AnchorButton>
          </li>
        );
      })}
    </ul>
  );
}

function MoreContacts({ companyId, name, domain }: { companyId: string; name: string; domain: string }) {
  const web = useWebSearch(companyId);
  return (
    <div className="tile mt-6 rounded-xl p-5">
      <p className="font-semibold">Need more contacts?</p>
      <p className="mt-0.5 text-[13px] text-muted">A web search uses 1 company search.</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button disabled={web.isPending} onClick={() => web.mutate()}>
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
    <Panel title="Status">
      <LayoutGroup id={`status-${entryId}`}>
        <div className="well grid grid-cols-2 gap-1.5 rounded-xl p-1.5" role="radiogroup" aria-label="Status">
          {(Object.keys(STATUS_UI) as Status[]).map((s) => {
            const on = status === s;
            return (
              <button
                key={s}
                role="radio"
                aria-checked={on}
                onClick={() => move.mutate({ id: entryId, status: s }, { onSettled: () => qc.invalidateQueries({ queryKey: keys.company(companyId) }) })}
                className={cx("relative isolate h-10 rounded-[8px] text-[14px] font-semibold transition-colors duration-150", on ? (s === "awaiting" ? "text-[#2a2205]" : "text-white") : "text-muted hover:text-ink")}
              >
                {on && <motion.span layoutId="status-pill" className={cx("gloss absolute inset-0 -z-10 rounded-[8px]", STATUS_UI[s].gloss)} transition={SPRING} />}
                {STATUS_UI[s].label}
              </button>
            );
          })}
        </div>
      </LayoutGroup>
    </Panel>
  );
}

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic },
});
const col = createColumnHelper<typeof features, Contact>();

function ReportContact({ id }: { id: string }) {
  const report = useMutation({ mutationFn: () => api(`/api/v1/directory/contacts/${id}/report`, { method: "POST", json: { reason: "" } }) });
  if (report.isSuccess) return <span className="whitespace-nowrap text-[12px] text-muted">Reported</span>;
  return (
    <button className="whitespace-nowrap text-[12px] font-semibold text-muted underline-offset-4 hover:text-ink hover:underline" disabled={report.isPending} onClick={() => report.mutate()}>
      Wrong contact?
    </button>
  );
}

function ContactsTable({ rows, onEmail, domain }: { rows: Contact[]; onEmail: (to: string) => void; domain: string }) {
  const [sorting, setSorting] = useState<SortingState>([{ id: "confidence", desc: true }]);
  const table = useTable({
    features,
    data: rows,
    columns: col.columns([
      col.accessor("value", {
        header: "Contact",
        cell: (c) => {
          const r = c.row.original;
          return <span className="tabular font-semibold text-ink max-md:[overflow-wrap:anywhere]">{r.kind === "phone" ? <a href={`tel:${r.value}`}>{formatPhone(r.value)}</a> : r.value}</span>;
        },
      }),
      col.accessor("label", { header: "Type", cell: (c) => c.getValue() ?? (c.row.original.kind === "phone" ? "Phone" : "Email") }),
      col.accessor("source", {
        header: "Where from",
        cell: (c) => {
          const r = c.row.original;
          if (r.source === "pattern") return "Mail server found";
          if (r.source === "import") return "Your import";
          if (r.source === "web" && r.sourceUrl) return <a className="block max-w-[150px] truncate underline-offset-4 hover:underline" href={r.sourceUrl} target="_blank" rel="noreferrer" title={r.sourceUrl}>Web: {new URL(r.sourceUrl).hostname.replace(/^www\./, "")}</a>;
          if (!r.sourceUrl) return "Website";
          const path = new URL(r.sourceUrl).pathname;
          return <a className="block max-w-[150px] truncate underline-offset-4 hover:underline" href={r.sourceUrl} target="_blank" rel="noreferrer" title={r.sourceUrl}>{path === "/" ? "Home page" : path}</a>;
        },
      }),
      col.accessor("confidence", {
        header: "Score",
        cell: (c) => (
          <span className="flex items-center gap-2 whitespace-nowrap">
            <TrustBadge r={c.row.original} domain={domain} />
            <span className="tabular font-semibold text-ink">{c.getValue()}</span>
          </span>
        ),
      }),
      col.display({
        id: "act",
        header: () => <span className="sr-only">Action</span>,
        cell: (c) => (
          <span className="flex items-center gap-3 md:flex-col md:items-start md:gap-1">
            {c.row.original.kind === "email" && (
              <Button tone="outline" size="sm" onClick={() => onEmail(c.row.original.value)}>
                Write email
              </Button>
            )}
            {c.row.original.source !== "import" && c.row.original.source !== "manual" && <ReportContact id={c.row.original.id} />}
          </span>
        ),
      }),
    ]),
    state: { sorting },
    onSortingChange: setSorting,
  });

  if (rows.length === 0) return <Empty>No emails yet. Search the web below, or try Google.</Empty>;

  return (
    <div className="relative md:overflow-x-auto md:px-px">
      <table className="w-full text-left text-[14px] max-md:block md:min-w-[580px]">
        <thead className="max-md:block">
          {table.getHeaderGroups().map((hg) => (
            <tr key={hg.id} className="border-b border-line text-[13px] text-muted max-md:block">
              {hg.headers.map((h) => (
                <th key={h.id} className={cx("whitespace-nowrap py-2.5 pr-3 font-semibold last:pr-0", h.column.id === "confidence" ? "max-md:block" : "max-md:hidden")}>
                  {h.column.getCanSort() ? (
                    <button onClick={h.column.getToggleSortingHandler()} className="hover:text-ink">
                      {flexRender(h.column.columnDef.header, h.getContext())}
                      {{ asc: " ↑", desc: " ↓" }[h.column.getIsSorted() as string] ?? ""}
                    </button>
                  ) : (
                    flexRender(h.column.columnDef.header, h.getContext())
                  )}
                  {h.column.id === "confidence" && <ScoreHelp />}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody className="divide-y divide-line max-md:block">
          {table.getRowModel().rows.map((r) => (
            <tr key={r.id} className="max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:gap-y-2 max-md:py-4">
              {r.getAllCells().map((c) => (
                <td key={c.id} className={cx("py-3 pr-3 text-muted last:pr-0 max-md:p-0", (c.column.id === "value" || c.column.id === "act") && "max-md:basis-full")}>{flexRender(c.column.columnDef.cell, c.getContext())}</td>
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
  const resumeFile = useProfile().data?.resumeFile ?? null;
  const [attach, setAttach] = useState(true);
  const attachResume = attach && resumeFile !== null;
  const root = useRef<HTMLDivElement>(null);
  const bringIntoView = (target: Element | null, block: ScrollLogicalPosition) => {
    if (!target) return;
    const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    requestAnimationFrame(() => target.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block }));
  };
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    bringIntoView(el, "start");
    el.querySelector<HTMLInputElement>("#instr")?.focus({ preventScroll: true });
  }, []);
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
      await api(`/api/emails/${draftId}/send`, { method: "POST", json: { ...value, attachResume } });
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
          json: { companyId, toAddress: form.getFieldValue("toAddress"), instructions: extra || undefined, attachResume },
        }),
      ),
    onSuccess: (d) => {
      setDraftId(d.id);
      form.setFieldValue("subject", d.subject);
      form.setFieldValue("body", d.body);
      setNote(d.needsProfile ? "Add your resume in Profile so drafts can mention your real experience." : null);
      bringIntoView(root.current?.querySelector("#body") ?? null, "center");
    },
    onSettled: () => qc.invalidateQueries({ queryKey: keys.usage }),
  });

  if (sent)
    return (
      <Card variant="inverse" className="p-6 md:p-7" role="status">
        <h2 className="text-[17px] font-semibold">Sending from your Gmail</h2>
        <p className="mt-1 text-[14px] text-veil">It shows under Your emails in a few seconds, and the company moves to Awaiting.</p>
        <Button tone="inverse" className="mt-5" onClick={onClose}>Done</Button>
      </Card>
    );

  return (
    <div ref={root} className="scroll-mt-24">
    <Panel
      title="Write an email"
      description={`To ${to}. A new AI draft uses 1 draft credit. Up to 3 rewrites are free.`}
      aside={<button className="font-semibold text-muted hover:text-ink" onClick={onClose}>Close</button>}
    >
      <div className="flex flex-col gap-2 sm:flex-row">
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
              <textarea id="body" rows={12} className={cx(textareaCls, "leading-relaxed")} value={f.state.value} onChange={(e) => f.handleChange(e.target.value)} />
              <FieldError>{f.state.meta.errors[0]?.message}</FieldError>
            </div>
          )}
        </form.Field>
        <AttachResume file={resumeFile} checked={attach} onChange={setAttach} />
        {sendError && (
          <p className="text-[14px] font-semibold" role="alert">
            {sendError.message}{" "}
            {sendError.code === "quota_exceeded" && <Link href="/app/billing" className="underline underline-offset-4">See plans</Link>}
            {sendError.code === "gmail_not_connected" && <Link href="/app/emails" className="underline underline-offset-4">Connect Gmail</Link>}
            {sendError.code === "no_resume" && <Link href="/app/settings" className="underline underline-offset-4">Go to Profile</Link>}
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
              Gmail isn&rsquo;t connected. <Link href="/app/emails" className="font-semibold text-ink underline underline-offset-4">Connect it</Link>
            </span>
          )}
        </div>
      </form>
    </Panel>
    </div>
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
    <Panel title="Call log">
      {pending.length > 0 && (
        <ul className="mb-4 space-y-2">
          {pending.map((c) => (
            <li key={c.id} className="tile flex items-center justify-between gap-2 rounded-xl px-4 py-3 outline outline-1 outline-brand/40">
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
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          setConfirm(null);
          if (canSave) add.mutate();
        }}
      >
        <Segmented
          label="Entry type"
          value={kind}
          onChange={setKind}
          options={[{ value: "call", label: "I called" }, { value: "note", label: "Note" }]}
          className="well rounded-[10px] p-1"
          itemClassName="flex-1"
        />

        {kind === "call" && (
          <label className="tile flex cursor-pointer items-center gap-3 rounded-xl px-4 py-3 text-[14px] font-semibold">
            <input type="checkbox" className="size-4 accent-[var(--color-brand)]" checked={noAnswer} onChange={(e) => setNoAnswer(e.target.checked)} />
            They didn&rsquo;t pick up
          </label>
        )}

        <AnimatePresence initial={false}>
        {kind === "call" && noAnswer && (
          <motion.fieldset
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.24, ease: EASE_OUT }}
            className="overflow-hidden"
          >
            <legend className="mb-2 text-[13px] font-semibold">Remind me to call back</legend>
            <div className="flex flex-wrap gap-2">
              {CALLBACK_CHOICES.map((c, i) => (
                <button
                  type="button"
                  key={c.label}
                  aria-pressed={callBack === i}
                  onClick={() => setCallBack(i)}
                  className={cx("h-9 rounded-[10px] px-3.5 text-[13px] font-semibold transition-colors", callBack === i ? "bg-ink text-sheet" : "border border-line-strong hover:border-ink")}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </motion.fieldset>
        )}
        </AnimatePresence>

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

      <h3 className="mt-6 border-t border-line pt-5 text-[14px] font-semibold">Activity</h3>
      <ol className="mt-3 space-y-4 text-[14px]">
        {history.length === 0 && <li className="text-muted">Nothing yet. Your calls, notes, emails and replies show up here.</li>}
        {history.map((h) => (
          <li key={h.id} className="relative pl-4 before:absolute before:left-0 before:top-[7px] before:size-1.5 before:rounded-full before:bg-line-strong">
            <span className="text-[12px] text-muted">{timeAgo(h.createdAt)}</span>
            <p>{h.body}</p>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
