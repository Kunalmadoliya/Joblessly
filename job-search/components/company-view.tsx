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
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import type { CompanyDetail } from "@/lib/data";
import { api, type Jsonify } from "@/lib/client/api";
import { runAndWait } from "@/lib/client/runs";
import { keys, useCallbackAction, useCallbacks, useCompany, useGmail, useMoveEntry, useProfile, useWebSearch, useWritingStyle } from "@/lib/client/queries";
import { ADJUSTMENT, ADJUSTMENTS, EMAIL_TEMPLATES, type Adjustment } from "@/lib/email-style";
import { sendInput } from "@/lib/validators";
import { CALLBACK_CHOICES, clock, formatPhone, timeAgo, timeUntil } from "./format";
import { GoogleLinks } from "./google-links";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { EASE_OUT, Segmented, SPRING } from "./motion";
import { BrandLoader } from "./brand-loader";
import { CompanyAbout } from "./company-about";
import { AttachResume, EMAIL_STATUS } from "./emails";
import { notifyError } from "./notify";
import { AnchorButton, Badge, Button, ButtonLink, Card, Empty, FieldError, Label, PageHeader, Panel, STATUS_UI, TextLink, cx, inputCls, textareaCls } from "./ui";

type Contact = Jsonify<CompanyDetail["contacts"][number]>;
type Status = keyof typeof STATUS_UI;

export function CompanyView() {
  const { id } = useParams<{ id: string }>();
  const { data, error, isLoading } = useCompany(id);
  const params = useSearchParams();
  // Undefined until the person opens or closes the composer. A link with ?write=1 opens it, for the address in ?to if it's one of ours.
  const [picked, setComposeTo] = useState<string | null | undefined>(undefined);
  const [role, setRole] = useState<string | null>(params.get("role")?.slice(0, 80) || null);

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
  const composeTo = picked === undefined ? (params.get("write") === "1" ? ((mails.find((c) => c.value === params.get("to")) ?? mails[0])?.value ?? null) : null) : picked;
  /** Set when nobody published this address. It names a published one to use instead, if we found any. */
  const guessNote = (to: string) => (mails.find((c) => c.value === to)?.source === "pattern" ? { better: mails.find((c) => c.source !== "pattern")?.value ?? null } : null);

  return (
    <div>
      <PageHeader
        title={company.name}
        wideActions
        description={
          <span className="inline-flex max-w-full flex-wrap items-center gap-x-3 gap-y-1.5">
            <a href={`https://${company.domain}`} target="_blank" rel="noreferrer" className="underline decoration-line-strong underline-offset-4 hover:text-ink hover:decoration-ink">
              {company.domain}
            </a>
            {entry && <Badge variant={STATUS_UI[entry.status].badge} className="sm:hidden">{STATUS_UI[entry.status].label}</Badge>}
          </span>
        }
        actions={
          <>
            {entry && <Badge variant={STATUS_UI[entry.status].badge} className="h-8 px-3.5 text-[13px] max-sm:hidden">{STATUS_UI[entry.status].label}</Badge>}
            {mails[0] && composeTo === null && (
              <Button tone="outline" onClick={() => setComposeTo(mails[0].value)}>Write email</Button>
            )}
            {phone && <AnchorButton href={`tel:${phone.value}`} tone="inverse"><span>Call<span className="max-sm:sr-only"> {formatPhone(phone.value)}</span></span></AnchorButton>}
          </>
        }
      />
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 max-sm:gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-5 max-sm:gap-4">
      <Panel title="About">
        {reading ? (
          <Empty className="animate-pulse motion-reduce:animate-none">Reading the website now. Contacts and a short brief appear here as soon as they&rsquo;re ready.</Empty>
        ) : company.summary ? (
          <CompanyAbout company={company} role={role} onRole={setRole} composing={composeTo !== null} onWrite={mails[0] ? () => setComposeTo(mails[0].value) : null} />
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
            <Composer companyId={company.id} to={composeTo} guess={guessNote(composeTo)} onPick={setComposeTo} role={role} onClearRole={() => setRole(null)} onClose={() => setComposeTo(null)} />
          </motion.div>
        )}
      </AnimatePresence>

      {emails.length > 0 && (
        <Panel title="Your emails" aside={<TextLink href="/app/emails">All emails</TextLink>}>
          <ul className="space-y-2 text-[14px]">
            {emails.map((e) => (
              <li key={e.id}>
                <Link href={`/app/emails?open=${e.id}`} className="tile tile-hover flex items-center justify-between gap-3 rounded-xl px-4 py-3 max-sm:flex-col max-sm:items-start max-sm:gap-2">
                  <span className="min-w-0 max-w-full truncate">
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
      <div className="flex min-w-0 flex-col gap-5 max-sm:gap-4 lg:sticky lg:top-10">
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
  Official: { dot: "bg-brand", hint: "Written on the company's own website." },
  Web: { dot: "bg-muted", hint: "Found on another site that names the company. Check before relying on it." },
  Guessed: { dot: "shadow-[inset_0_0_0_1.5px_var(--color-muted)]", hint: "A common address like hr@ at their domain. Their mail server exists, but the address isn't published." },
  Yours: { dot: "bg-ink", hint: "You added it." },
} as const;

function trustOf(r: Contact, domain: string): keyof typeof TRUST {
  if (r.source === "import" || r.source === "manual") return "Yours";
  if (r.source === "pattern") return "Guessed";
  if (r.source === "web") return onDomain(r.sourceUrl, domain) ? "Official" : "Web";
  return "Official";
}

function Trust({ t }: { t: keyof typeof TRUST }) {
  return (
    <span title={TRUST[t].hint} className={cx("inline-flex items-center gap-1.5 whitespace-nowrap", t === "Official" && "font-medium text-brand")}>
      <i aria-hidden className={cx("size-[7px] shrink-0 rounded-full", TRUST[t].dot)} />
      {t}
    </span>
  );
}

const DOT = "before:mr-2 before:content-['·']";

/** One quiet line under a contact: how sure we are, what it is, and where it was found. */
function About({ r, domain, kind, score }: { r: Contact; domain: string; kind?: string; score?: number }) {
  const source = r.sourceUrl && r.source !== "pattern" ? new URL(r.sourceUrl) : null;
  return (
    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] text-muted">
      <Trust t={trustOf(r, domain)} />
      {kind && <span className={DOT}>{kind}</span>}
      {r.label && r.label !== kind && <span className={DOT}>{r.label}</span>}
      {/* Narrow tables have no score column, so the score joins this line. */}
      {score !== undefined && <span className={cx(DOT, "tabular @xl:hidden")}>Score {score}</span>}
      {source && (
        <span className={cx(DOT, "flex min-w-0 max-w-[200px] @max-xl:hidden")}>
          <a href={source.href} target="_blank" rel="noreferrer" title={source.href} className="truncate underline-offset-4 hover:text-ink hover:underline">
            {source.hostname.replace(/^www\./, "")}
          </a>
        </span>
      )}
    </p>
  );
}

function ScoreHelp() {
  const id = useId();
  return (
    <>
      <button
        popoverTarget={id}
        aria-label="What the score means"
        className="ml-1.5 relative inline-grid size-5 place-items-center rounded-full border border-line-strong align-middle text-[11px] max-lg:text-[12px] font-bold after:absolute after:-inset-2.5 text-muted hover:text-ink"
      >
        i
      </button>
      <div id={id} popover="auto" className="m-auto w-[min(92vw,24rem)] overflow-visible rounded-xl border border-line bg-sheet p-5 text-left text-[14px] font-normal whitespace-normal text-ink shadow-xl backdrop:bg-black/30">
        <p className="font-semibold">What the score means</p>
        <p className="mt-1.5 text-muted">How sure we are that a contact belongs to this company, from 0 to 100. Higher is better. Hiring addresses like hr@ or careers@ score higher.</p>
        <ul className="mt-3 space-y-2">
          {(Object.keys(TRUST) as (keyof typeof TRUST)[]).map((k) => (
            <li key={k} className="flex items-start gap-2.5">
              <span className="w-20 shrink-0"><Trust t={k} /></span>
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
    <ul className="@container divide-y divide-line border-y border-line">
      {rows.map((r) => {
        const kind = phoneKind(r.value);
        return (
          <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5">
            <div className="min-w-0 flex-1">
              <p className="tabular text-[16px] font-medium">{formatPhone(r.value)}</p>
              <About r={r} domain={domain} kind={kind} />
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
    <div className="tile mt-6 rounded-xl p-5 max-sm:mt-4 max-sm:p-4">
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
        <div className="well grid grid-cols-2 gap-1.5 rounded-xl p-1.5 max-lg:grid-cols-6 max-lg:*:col-span-2 max-lg:*:nth-[n+4]:col-span-3" role="radiogroup" aria-label="Status">
          {(Object.keys(STATUS_UI) as Status[]).map((s) => {
            const on = status === s;
            return (
              <button
                key={s}
                role="radio"
                aria-checked={on}
                onClick={() => move.mutate({ id: entryId, status: s }, { onSettled: () => qc.invalidateQueries({ queryKey: keys.company(companyId) }) })}
                className={cx("relative isolate h-10 max-lg:h-11 rounded-[8px] text-[14px] font-semibold transition-colors duration-150", on ? (s === "awaiting" ? "text-[#2a2205]" : "text-white") : "text-muted hover:text-ink")}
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

/** A small flag, with the question asked before anything is reported. */
function ReportContact({ id, value }: { id: string; value: string }) {
  const pop = useId();
  const report = useMutation({ meta: { inline: true }, mutationFn: () => api(`/api/v1/directory/contacts/${id}/report`, { method: "POST", json: { reason: "" } }) });
  return (
    <>
      <button popoverTarget={pop} aria-label={`Report ${value} as wrong`} title={report.isSuccess ? "Reported" : "Wrong contact?"} className={cx("grid size-8 max-lg:size-10 shrink-0 place-items-center rounded-[10px] transition-colors hover:bg-paper", report.isSuccess ? "text-brand" : "text-muted hover:text-ink")}>
        <svg viewBox="0 0 24 24" className="size-4" fill={report.isSuccess ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 21V4m0 0h12.5l-2.6 4.2 2.6 4.3H5" /></svg>
      </button>
      <div id={pop} popover="auto" className="m-auto w-[min(92vw,22rem)] rounded-xl border border-line bg-sheet p-5 text-left text-[14px] text-ink shadow-xl backdrop:bg-black/30">
        <p className="font-semibold">{report.isSuccess ? "Thanks, we’ve noted it" : "Is this contact wrong?"}</p>
        <p className="mt-1.5 text-muted [overflow-wrap:anywhere]">{report.isSuccess ? `${value} is reported. We check addresses that people report.` : `Report ${value} if it bounced or isn’t this company’s.`}</p>
        <FieldError>{report.error?.message}</FieldError>
        <div className="mt-4 flex gap-2">
          {!report.isSuccess && <Button size="sm" disabled={report.isPending} onClick={() => report.mutate()}>{report.isPending ? "Reporting…" : "Report it"}</Button>}
          <Button size="sm" tone="outline" popoverTarget={pop} popoverTargetAction="hide">{report.isSuccess ? "Close" : "Cancel"}</Button>
        </div>
      </div>
    </>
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
        cell: (c) => (
          <>
            <p className="text-[15px] font-medium text-ink [overflow-wrap:anywhere]">
              {/* A long address breaks at the @ first. */}
              {c.getValue().split("@")[0]}<wbr />@{c.getValue().split("@")[1]}
            </p>
            <About r={c.row.original} domain={domain} score={c.row.original.confidence} />
          </>
        ),
      }),
      col.accessor("confidence", { header: "Score", cell: (c) => <span className="tabular text-[15px] font-medium text-ink">{c.getValue()}</span> }),
      col.display({
        id: "act",
        header: () => <span className="sr-only">Action</span>,
        cell: ({ row: { original: r } }) => (
          <span className="flex items-center justify-end gap-1">
            <Button tone="outline" size="sm" aria-label={`Write email to ${r.value}`} onClick={() => onEmail(r.value)} className="@max-md:w-11 @max-md:!px-0">
              <svg viewBox="0 0 24 24" className="size-[18px] @md:hidden" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3.5 6h17v12.5h-17zM4 7l8 6.5L20 7" /></svg>
              <span className="@max-md:hidden">Write email</span>
            </Button>
            {r.source !== "import" && r.source !== "manual" && <ReportContact id={r.id} value={r.value} />}
          </span>
        ),
      }),
    ]),
    state: { sorting },
    onSortingChange: setSorting,
  });

  if (rows.length === 0) return <Empty>No emails yet. Search the web below, or try Google.</Empty>;

  return (
    <div className="@container">
      <table className="w-full text-left">
        <thead>
          {table.getHeaderGroups().map((hg) => (
            <tr key={hg.id} className="border-b border-line text-[13px] text-muted">
              {hg.headers.map((h) => (
                <th key={h.id} className={cx("whitespace-nowrap pb-2.5 font-medium", h.column.id === "value" && "w-full", h.column.id === "confidence" && "@max-xl:text-right", h.column.id === "act" && "@max-xl:hidden")}>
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
        <tbody className="divide-y divide-line">
          {table.getRowModel().rows.map((r) => (
            <tr key={r.id}>
              {r.getAllCells().map((c) => (
                <td key={c.id} className={cx("py-3", c.column.id === "value" && "pr-3", c.column.id === "confidence" && "@max-xl:hidden", c.column.id === "act" && "@xl:pl-5")}>{flexRender(c.column.columnDef.cell, c.getContext())}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The email box, out of reach behind one step: the resume. */
function ResumeFirst({ companyId, to, role, onClose }: Pick<ComposerProps, "companyId" | "to" | "role" | "onClose">) {
  const back = `/app/companies/${companyId}?${new URLSearchParams({ write: "1", to, ...(role ? { role } : {}) })}`;
  return (
    <section className="surface relative isolate overflow-hidden rounded-card" aria-labelledby="resume-first">
      <div aria-hidden className="select-none blur-[3px]">
        <div className="flex h-12 items-center justify-between bg-paper px-6 text-[14px] font-medium">
          New message
          <span className="flex gap-4 text-muted"><span>–</span><span>×</span></span>
        </div>
        <div className="space-y-4 px-6 pb-6 pt-4 text-[14.5px]">
          <p className="truncate border-b border-line pb-3.5"><span className="mr-3 text-muted">To</span>{to}</p>
          <p className="truncate border-b border-line pb-3.5"><span className="mr-3 text-muted">Subject</span>{role ?? ""}</p>
          <div className="space-y-3 pb-3 pt-1">
            {["w-1/4", "w-11/12", "w-4/5", "w-10/12", "w-2/3", "w-3/4", "w-1/3"].map((w) => (
              <span key={w} className={cx("block h-3 rounded-full bg-line", w)} />
            ))}
          </div>
          <span className="inline-flex h-10 items-center rounded-xl bg-brand px-7 font-medium text-on-brand">Send</span>
        </div>
      </div>
      <div className="absolute inset-0 z-10 grid place-items-center bg-sheet/45 p-5">
        <div className="rise-sm w-full max-w-[380px] rounded-2xl border border-line bg-sheet p-6 text-center shadow-[0_18px_44px_-18px_rgb(16_24_40/0.3)]">
          <h2 id="resume-first" className="text-[18px] font-semibold tracking-[-0.01em]">Upload your resume first</h2>
          <p className="mt-1.5 text-[14px] text-muted">AI writes this email from your real work. You come back here after.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <ButtonLink href={`/app/settings?${new URLSearchParams({ next: back })}`}>Upload resume</ButtonLink>
            <Button tone="ghost" onClick={onClose}>Not now</Button>
          </div>
        </div>
      </div>
    </section>
  );
}

type ComposerProps = {
  companyId: string;
  to: string;
  guess: { better: string | null } | null;
  onPick: (to: string) => void;
  role: string | null;
  onClearRole: () => void;
  onClose: () => void;
};

function Composer({ companyId, to, guess, onPick, role, onClearRole, onClose }: ComposerProps) {
  const qc = useQueryClient();
  const gmail = useGmail();
  const profile = useProfile().data;
  const resumeFile = profile?.resumeFile ?? null;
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
  const [jobPosting, setJobPosting] = useState<string | null>(null);
  const [adjusted, setAdjusted] = useState<Adjustment | null>(null);
  const writing = useWritingStyle().data;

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
    mutationFn: (adjust: Adjustment | null) =>
      runAndWait<{ id: string; subject: string; body: string; needsProfile: boolean }>(() =>
        api<{ runId: string }>("/api/v1/outreach/drafts", {
          method: "POST",
          json: {
            companyId,
            toAddress: form.getFieldValue("toAddress"),
            instructions: instructions || undefined,
            targetRole: role ?? undefined,
            jobPosting: jobPosting?.trim() || undefined,
            attachResume,
            ...(adjust ? { adjust, currentBody: form.getFieldValue("body") } : {}),
          },
        }),
      ),
    onSuccess: (d, adjust) => {
      setAdjusted(adjust);
      keepStyle.reset();
      setDraftId(d.id);
      form.setFieldValue("subject", d.subject);
      form.setFieldValue("body", d.body);
      setNote(d.needsProfile ? "Add your resume in Profile so drafts can mention your real experience." : null);
      bringIntoView(root.current?.querySelector("#body") ?? null, "center");
    },
    onSettled: () => qc.invalidateQueries({ queryKey: keys.usage }),
  });

  const keepStyle = useMutation({
    mutationFn: (a: Adjustment) => api("/api/profile/style", { method: "PUT", json: { ...writing!.style, template: ADJUSTMENT[a].template } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.style }),
  });
  const keepTemplate = adjusted && ADJUSTMENT[adjusted].template;
  const canKeep = keepTemplate && writing && writing.allowed.includes(keepTemplate) && writing.style.template !== keepTemplate;

  if (sent)
    return (
      <Card variant="inverse" className="p-6 md:p-7" role="status">
        <h2 className="text-[17px] font-semibold">Sending from your Gmail</h2>
        <p className="mt-1 text-[14px] text-veil">It shows under Your emails in a few seconds, and the company moves to Awaiting.</p>
        <Button tone="inverse" className="mt-5" onClick={onClose}>Done</Button>
      </Card>
    );

  if (profile && !profile.resumeText.trim())
    return (
      <div ref={root} className="scroll-mt-24">
        <ResumeFirst companyId={companyId} to={to} role={role} onClose={onClose} />
      </div>
    );

  return (
    <div ref={root} className="scroll-mt-24">
    <Panel
      title="Write an email"
      description={`To ${to}. A new AI draft uses 1 draft credit. Up to 3 rewrites are free.`}
      aside={<button className="font-semibold text-muted hover:text-ink max-lg:-m-2 max-lg:p-3" onClick={onClose}>Close</button>}
    >
      {role && (
        <p className="mb-3 flex w-fit max-w-full items-center gap-1 rounded-[10px] bg-brand-tint py-1 pl-3 pr-1 text-[14px] text-ink-soft">
          <span className="min-w-0 truncate">For the job <span className="font-medium text-ink">{role}</span></span>
          <button type="button" aria-label={`Don’t mention ${role}`} onClick={onClearRole} className="grid size-7 shrink-0 place-items-center rounded-lg text-muted hover:text-ink">
            <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="m4 4 8 8M12 4l-8 8" /></svg>
          </button>
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="instr" className="sr-only">Anything the draft should mention</label>
        <input id="instr" className={inputCls} placeholder="Optional: anything to mention, like “I can join in 2 weeks”" value={instructions} onChange={(e) => setInstructions(e.target.value)} />
        <Button tone={draftId ? "outline" : "solid"} className="h-11" disabled={draft.isPending} onClick={() => draft.mutate(null)}>
          {draft.isPending ? "Drafting…" : draftId ? "Redraft" : "Draft with AI"}
        </Button>
      </div>
      {jobPosting !== null && (
        <div className="mt-3">
          <Label htmlFor="jd">Job description</Label>
          <textarea id="jd" rows={4} maxLength={4000} className={textareaCls} placeholder="Paste it here. AI links your real skills to it." value={jobPosting} onChange={(e) => setJobPosting(e.target.value)} />
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] text-muted">
        {jobPosting === null && <button type="button" className="font-medium text-brand hover:underline max-lg:py-2" onClick={() => setJobPosting("")}>Add job description</button>}
        {writing && (
          <span>
            Style: {EMAIL_TEMPLATES[writing.allowed.includes(writing.style.template) ? writing.style.template : "simple"].name}.{" "}
            <Link href="/app/settings#writing-style" className="font-medium text-brand hover:underline">Change</Link>
          </span>
        )}
      </div>
      {note && <p className="mt-2 text-[13px] font-semibold">{note}</p>}

      <form
        className="mt-6 space-y-4"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          await form.handleSubmit().catch(notifyError);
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
        {guess && (
          <p className="!mt-2 text-[13px] text-muted">
            This address is a guess. The company doesn&rsquo;t publish it, so your email may bounce.
            {guess.better && <> <button type="button" onClick={() => onPick(guess.better!)} className="font-medium text-brand underline-offset-4 hover:underline [overflow-wrap:anywhere]">Use {guess.better}</button></>}
          </p>
        )}
        <form.Field name="body">
          {(f) => (
            <div>
              <Label htmlFor="body">Email</Label>
              <textarea id="body" rows={12} className={cx(textareaCls, "leading-relaxed")} value={f.state.value} onChange={(e) => f.handleChange(e.target.value)} />
              {draftId && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {ADJUSTMENTS.map((a) => (
                    <Button key={a} type="button" tone="outline" size="sm" disabled={draft.isPending} onClick={() => draft.mutate(a)}>
                      {draft.isPending && draft.variables === a ? "Rewriting…" : ADJUSTMENT[a].label}
                    </Button>
                  ))}
                  {keepStyle.isSuccess ? (
                    <span role="status" className="text-[13px] text-muted">Saved. New drafts will sound like this.</span>
                  ) : (
                    canKeep && (
                      <button type="button" className="text-[13px] font-medium text-brand hover:underline max-lg:py-2" disabled={keepStyle.isPending} onClick={() => keepStyle.mutate(adjusted)}>
                        Always write like this
                      </button>
                    )
                  )}
                </div>
              )}
              <FieldError>{f.state.meta.errors[0]?.message}</FieldError>
            </div>
          )}
        </form.Field>
        <AttachResume file={resumeFile} checked={attach} onChange={setAttach} />
        <div className="flex flex-wrap items-center gap-3">
          <form.Subscribe selector={(s) => s.isSubmitting}>
            {(busy) => (
              <Button type="submit" size="lg" className="max-sm:w-full" disabled={busy || !draftId}>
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
          itemClassName="flex-1 max-lg:h-11"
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
                  className={cx("h-9 max-lg:h-11 max-sm:flex-auto rounded-[10px] px-3.5 text-[13px] font-semibold transition-colors", callBack === i ? "bg-ink text-sheet" : "border border-line-strong hover:border-ink")}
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
        {confirm && <p className="text-[13px] font-semibold" role="status">{confirm}</p>}
      </form>

      <h3 className="mt-6 border-t border-line pt-5 text-[14px] font-semibold">Activity</h3>
      <ol className="mt-3 space-y-4 text-[14px]">
        {history.length === 0 && <li className="text-muted">Nothing yet. Your calls, notes, emails and replies show up here.</li>}
        {history.map((h) => (
          <li key={h.id} className="relative pl-4 before:absolute before:left-0 before:top-[7px] before:size-1.5 before:rounded-full before:bg-line-strong">
            <span className="text-[12px] text-muted max-lg:text-[13px]">{timeAgo(h.createdAt)}</span>
            <p>{h.body}</p>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
