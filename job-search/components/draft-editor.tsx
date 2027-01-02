"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { api, type Jsonify } from "@/lib/client/api";
import { keys, useGmail, useProfile, type EmailDetail, type EmailListRow } from "@/lib/client/queries";
import type { CompanyDetail } from "@/lib/data";
import { emailProblems, type EmailFields as Fields } from "@/lib/email-fields";
import { DraftTools, useAutosave } from "./draft-tools";
import { useConnectGmail } from "./gmail";
import { Button, FieldError, Label, TextLink, cx, inputCls, textareaCls, type BadgeVariant } from "./ui";

export const EMAIL_STATUS: Record<EmailDetail["status"], { label: string; badge: BadgeVariant }> = {
  draft: { label: "Draft", badge: "dashed" },
  sending: { label: "Sending…", badge: "soft" },
  sent: { label: "Sent", badge: "solid" },
  failed: { label: "Not sent", badge: "outline" },
};

export type EditableDraft = { id: string; companyId: string | null; toAddress: string; subject: string; body: string; usedFacts: string[] | null };
const fieldsOf = (d: Fields): Fields => ({ toAddress: d.toAddress, subject: d.subject, body: d.body });
const same = (a: Fields, b: Fields) => a.toAddress === b.toAddress && a.subject === b.subject && a.body === b.body;

/** One unsent email: edit it, change it with AI, send it. It saves itself. */
export function DraftEditor({ draft, targetRole, jobPosting, underTo, onSent, className }: { draft: EditableDraft; targetRole?: string; jobPosting?: string; underTo?: ReactNode; onSent?: () => void; className?: string }) {
  const qc = useQueryClient();
  const gmail = useGmail();
  const connect = useConnectGmail();
  const resumeFile = useProfile().data?.resumeFile ?? null;
  const [value, setValue] = useState(() => fieldsOf(draft));
  const [stored, setStored] = useState(() => fieldsOf(draft));
  const [usedFacts, setUsedFacts] = useState(draft.usedFacts ?? []);
  const [attach, setAttach] = useState(true);
  const [rewriting, setRewriting] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<keyof Fields, string>>>({});
  const attachResume = attach && resumeFile !== null;

  /** The lists and other open copies of this email show what was saved, without loading it again. */
  const remember = (next: Partial<Fields> & { usedFacts?: string[] }) => {
    qc.setQueryData<Jsonify<EmailDetail>>(keys.email(draft.id), (e) => e && { ...e, ...next });
    qc.setQueryData<Jsonify<EmailListRow>[]>(keys.emails, (rows) => rows?.map((e) => (e.id === draft.id ? { ...e, toAddress: next.toAddress ?? e.toAddress, subject: next.subject ?? e.subject } : e)));
    if (draft.companyId) qc.setQueryData<Jsonify<CompanyDetail>>(keys.company(draft.companyId), (c) => c && { ...c, emails: c.emails.map((e) => (e.id === draft.id ? { ...e, ...next } : e)) });
  };
  const write = async (next: Fields) => {
    await api(`/api/emails/${draft.id}`, { method: "PATCH", json: next });
    setStored(next);
    remember(next);
  };

  const send = useMutation({
    mutationFn: () => api(`/api/emails/${draft.id}/send`, { method: "POST", json: { ...value, attachResume } }),
    onSuccess: () => {
      for (const queryKey of [keys.email(draft.id), keys.emails, keys.usage, ...(draft.companyId ? [keys.company(draft.companyId)] : [])]) qc.invalidateQueries({ queryKey });
      onSent?.();
    },
  });
  const sending = send.isPending || send.isSuccess;
  const save = useAutosave({ value, dirty: !same(value, stored), valid: !Object.keys(emailProblems(value)).length, paused: rewriting || sending, write });

  const check = () => {
    const next = emailProblems(value);
    setErrors(next);
    return !Object.keys(next).length;
  };
  const field = (name: keyof Fields) => ({
    id: name,
    value: value[name],
    readOnly: rewriting || sending,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setValue((v) => ({ ...v, [name]: e.target.value })),
  });

  return (
    <form
      className={cx("space-y-4", className)}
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
      {underTo}
      <div>
        <Label htmlFor="subject">Subject</Label>
        <input className={inputCls} {...field("subject")} />
        <FieldError>{errors.subject}</FieldError>
      </div>
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <Label htmlFor="body">Email</Label>
          <span role="status" className="text-[13px] text-muted">
            {rewriting ? "AI is writing…" : save.state === "saving" ? "Saving…" : save.state === "saved" ? "Saved" : save.state === "failed" ? "Not saved. Press Save draft." : ""}
          </span>
        </div>
        <textarea rows={14} className={cx(textareaCls, "field-sizing-content min-h-[300px] !text-[16px] leading-relaxed transition-opacity", rewriting && "opacity-60")} {...field("body")} />
        <FieldError>{errors.body}</FieldError>
      </div>
      {draft.companyId && (
        <DraftTools
          emailId={draft.id}
          about={{ companyId: draft.companyId, toAddress: value.toAddress, targetRole, jobPosting: jobPosting?.trim() || undefined, attachResume }}
          text={{ subject: value.subject, body: value.body }}
          usedFacts={usedFacts}
          beforeRewrite={save.flush}
          onBusy={setRewriting}
          disabled={sending}
          onText={(next, by) => {
            const fields = { ...value, subject: next.subject, body: next.body };
            setValue(fields);
            setUsedFacts(next.usedFacts);
            // AI's version is already saved. An undone one is saved like typing.
            if (by === "ai") setStored({ ...stored, subject: next.subject, body: next.body });
            remember({ ...(by === "ai" ? { subject: next.subject, body: next.body } : {}), usedFacts: next.usedFacts });
          }}
        />
      )}
      <AttachResume file={resumeFile} checked={attach} onChange={setAttach} />
      <div className="flex flex-wrap items-center gap-2">
        {gmail.data && !gmail.data.canSend ? (
          <Button type="button" disabled={connect.isPending} onClick={() => connect.mutate(false)}>Connect Gmail to send</Button>
        ) : (
          <Button type="submit" disabled={sending || rewriting}>{sending ? "Sending…" : "Send from Gmail"}</Button>
        )}
        <Button type="button" tone="outline" disabled={same(value, stored) || save.state === "saving" || sending || rewriting} onClick={() => check() && void save.flush()}>Save draft</Button>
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
