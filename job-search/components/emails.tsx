"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { api, ApiError, type Jsonify } from "@/lib/client/api";
import { keys, useEmail, useEmails, useGmail, useProfile, type EmailDetail } from "@/lib/client/queries";
import { sendInput } from "@/lib/validators";
import { BrandLoader } from "./brand-loader";
import { timeAgo } from "./format";
import { Segmented } from "./motion";
import { Badge, Button, Card, FieldError, Label, PageHeader, Panel, TextLink, cx, inputCls, textareaCls, type BadgeVariant } from "./ui";

type Status = EmailDetail["status"];

export const EMAIL_STATUS: Record<Status, { label: string; badge: BadgeVariant }> = {
  draft: { label: "Draft", badge: "dashed" },
  sending: { label: "Sending…", badge: "soft" },
  sent: { label: "Sent", badge: "solid" },
  failed: { label: "Not sent", badge: "outline" },
};

const FILTERS = [
  { value: "all", label: "All" },
  { value: "draft", label: "Drafts" },
  { value: "sent", label: "Sent" },
  { value: "failed", label: "Not sent" },
] as const;
type Filter = (typeof FILTERS)[number]["value"];

/** Every email you've drafted or sent, newest first. */
export function EmailsList() {
  const { data, isLoading } = useEmails();
  const [filter, setFilter] = useState<Filter>("all");
  const rows = (data ?? []).filter((e) => filter === "all" || e.status === filter || (filter === "sent" && e.status === "sending"));
  const count = (f: Filter) => (data ?? []).filter((e) => f === "all" || e.status === f || (f === "sent" && e.status === "sending")).length;

  if (isLoading) return <BrandLoader />;

  return (
    <div>
      <PageHeader title="Emails" description="Drafts and emails you sent from Joblessly. Open one to read it, or edit a draft and send it." />
      <Card className="overflow-hidden">
        <div className="overflow-x-auto p-3 [scrollbar-width:none]">
          <Segmented
            role="tablist"
            label="Filter emails"
            value={filter}
            onChange={setFilter}
            options={FILTERS.map((f) => ({
              value: f.value,
              label: (
                <>
                  {f.label}
                  {count(f.value) > 0 && <span className="tabular min-w-5 rounded-md bg-ink/[0.06] px-1.5 text-center text-[12px] leading-5 text-muted">{count(f.value)}</span>}
                </>
              ),
            }))}
            className="well w-max rounded-[10px] p-1"
            itemClassName="h-9 px-3.5 text-[13px]"
          />
        </div>
        <ul className="space-y-2.5 px-3 pb-3">
          {rows.length === 0 && (
            <li className="px-6 py-14 text-center">
              <p className="text-[15px] font-medium">{filter === "draft" ? "No drafts" : filter === "failed" ? "Nothing failed" : "No emails yet"}</p>
              <p className="mt-1 text-[13px] text-muted">Open a company and press Write email to start one.</p>
            </li>
          )}
          {rows.map((e) => (
            <li key={e.id}>
              <Link href={`/app/emails/${e.id}`} className="tile tile-hover flex items-center gap-3.5 rounded-xl px-4 py-3.5 sm:px-5">
                <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-tint text-[13px] font-semibold uppercase text-brand">
                  {e.companyName[0] ?? "?"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-[14px]">
                    <span className="truncate font-medium">{e.companyName}</span>
                    <span className="hidden truncate text-[13px] text-muted sm:inline">to {e.toAddress}</span>
                  </span>
                  <span className="block truncate text-[14px] text-ink-soft">{e.subject || "(no subject)"}</span>
                  {e.status === "failed" && e.error && <span className="block truncate text-[12.5px] text-muted">{e.error}</span>}
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1.5">
                  <Badge variant={EMAIL_STATUS[e.status].badge}>{EMAIL_STATUS[e.status].label}</Badge>
                  <span className="tabular text-[12px] text-muted">{timeAgo(e.sentAt ?? e.updatedAt)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

/** One email: read it once it's sent; edit and send it while it's a draft or failed. */
export function EmailView() {
  const { id } = useParams<{ id: string }>();
  const { data: email, isLoading, error } = useEmail(id);

  if (isLoading) return <BrandLoader />;
  if (error || !email)
    return (
      <Panel title="We couldn't open this email">
        <p className="text-[14px] text-muted">
          {error?.message ?? "It may have been deleted."} <TextLink href="/app/emails">Back to emails</TextLink>
        </p>
      </Panel>
    );

  const editable = email.status === "draft" || email.status === "failed";
  return (
    <div>
      <Link href="/app/emails" className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink">
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M15 18l-6-6 6-6" />
        </svg>
        All emails
      </Link>
      <PageHeader
        title={email.subject || "(no subject)"}
        description={
          <>
            To {email.toAddress} at <TextLink href={`/app/companies/${email.companyId}`}>{email.companyName}</TextLink>
          </>
        }
        actions={<Badge variant={EMAIL_STATUS[email.status].badge} className="h-8 px-3.5 text-[13px]">{EMAIL_STATUS[email.status].label}</Badge>}
      />
      {editable ? <EmailEditor key={email.id} email={email} /> : <EmailRead email={email} />}
    </div>
  );
}

function EmailRead({ email }: { email: Jsonify<EmailDetail> }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <Panel>
        <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{email.body}</p>
      </Panel>
      <Panel title="Details">
        <dl className="divide-y divide-line border-y border-line text-[14px]">
          <Row label="To" value={email.toAddress} />
          <Row label="Company" value={<TextLink href={`/app/companies/${email.companyId}`}>{email.companyName}</TextLink>} />
          <Row label={email.status === "sending" ? "Status" : "Sent"} value={email.status === "sending" ? "Sending now…" : email.sentAt ? timeAgo(email.sentAt) : "—"} />
        </dl>
        {email.gmailThreadId && (
          <a
            href={`https://mail.google.com/mail/u/0/#all/${email.gmailThreadId}`}
            target="_blank"
            rel="noreferrer"
            className="mt-5 inline-flex h-10 items-center rounded-[10px] px-4 text-[14px] font-medium chip"
          >
            Open in Gmail
          </a>
        )}
      </Panel>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 truncate text-right font-medium">{value}</dd>
    </div>
  );
}

/** Edit a draft or a failed email, save it, or send it from Gmail. */
function EmailEditor({ email }: { email: Jsonify<EmailDetail> }) {
  const qc = useQueryClient();
  const gmail = useGmail();
  const resumeFile = useProfile().data?.resumeFile ?? null;
  const [value, setValue] = useState({ toAddress: email.toAddress, subject: email.subject, body: email.body });
  const [attach, setAttach] = useState(true);
  const [errors, setErrors] = useState<Partial<Record<keyof typeof value, string>>>({});
  const [saved, setSaved] = useState(false);
  const [sent, setSent] = useState(false);
  const dirty = value.toAddress !== email.toAddress || value.subject !== email.subject || value.body !== email.body;

  const refresh = () => {
    qc.invalidateQueries({ queryKey: keys.email(email.id) });
    qc.invalidateQueries({ queryKey: keys.emails });
    qc.invalidateQueries({ queryKey: keys.company(email.companyId) });
  };

  /** Check the fields the same way the server does. Returns false and shows errors if any are wrong. */
  const check = () => {
    const r = sendInput.safeParse(value);
    if (r.success) return setErrors({}), true;
    const next: typeof errors = {};
    for (const i of r.error.issues) next[i.path[0] as keyof typeof value] ??= i.message;
    setErrors(next);
    return false;
  };

  const save = useMutation({
    mutationFn: () => api(`/api/emails/${email.id}`, { method: "PATCH", json: value }),
    onSuccess: () => {
      setSaved(true);
      refresh();
    },
  });
  const send = useMutation({
    mutationFn: async () => {
      // Save first so the email on record is the one that goes out.
      if (dirty) await api(`/api/emails/${email.id}`, { method: "PATCH", json: value });
      return api(`/api/emails/${email.id}/send`, { method: "POST", json: { ...value, attachResume: attach && resumeFile !== null } });
    },
    onSuccess: () => {
      setSent(true);
      refresh();
      qc.invalidateQueries({ queryKey: keys.usage });
    },
  });
  const sendError = send.error instanceof ApiError ? send.error : send.error ? new ApiError("Sending failed. Try again.", 500) : null;

  if (sent)
    return (
      <Card variant="inverse" className="p-6 md:p-7" role="status">
        <h2 className="text-[17px] font-semibold">Sending from your Gmail</h2>
        <p className="mt-1 text-[14px] text-veil">This page updates when it&rsquo;s sent, and the company moves to Awaiting.</p>
      </Card>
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
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <Panel>
        {email.status === "failed" && email.error && (
          <p className="tile mb-5 rounded-xl px-4 py-3 text-[14px] outline outline-1 outline-brand/40" role="alert">
            <span className="font-semibold">This email wasn&rsquo;t sent.</span> {email.error}
          </p>
        )}
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (check()) send.mutate();
          }}
        >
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
          <div>
            <Label htmlFor="body">Email</Label>
            <textarea rows={14} className={cx(textareaCls, "leading-relaxed")} {...field("body")} />
            <FieldError>{errors.body}</FieldError>
          </div>
          {sendError && (
            <p className="text-[14px] font-semibold" role="alert">
              {sendError.message}{" "}
              {sendError.code === "quota_exceeded" && <Link href="/app/billing" className="underline underline-offset-4">See plans</Link>}
              {sendError.code === "gmail_not_connected" && <Link href="/app/account#gmail" className="underline underline-offset-4">Connect Gmail</Link>}
              {sendError.code === "no_resume" && <Link href="/app/settings" className="underline underline-offset-4">Go to Profile</Link>}
            </p>
          )}
          <FieldError>{save.error?.message}</FieldError>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" size="lg" disabled={send.isPending}>{send.isPending ? "Sending…" : "Send from Gmail"}</Button>
            <Button type="button" tone="outline" size="lg" disabled={!dirty || save.isPending || send.isPending} onClick={() => check() && save.mutate()}>
              {save.isPending ? "Saving…" : "Save draft"}
            </Button>
            {saved && !dirty && <span className="text-[13px] text-muted" role="status">Saved</span>}
          </div>
        </form>
      </Panel>
      <div className="flex flex-col gap-5">
        <Panel title="Attachment">
          <AttachResume file={resumeFile} checked={attach} onChange={setAttach} />
        </Panel>
        {gmail.data && !gmail.data.canSend && (
          <Panel title="Gmail">
            <p className="text-[14px] text-muted">
              Gmail isn&rsquo;t connected yet. <TextLink href="/app/account#gmail">Connect it</TextLink> to send.
            </p>
          </Panel>
        )}
      </div>
    </div>
  );
}

/** "Attach my resume" with the file's name, or a link to upload one. */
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
        <span className="font-semibold">Attach my resume</span>
        <span className="block truncate text-[13px] text-muted">{file.name}</span>
      </span>
    </label>
  );
}
