"use client";

import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { api } from "@/lib/client/api";
import { keys, useGmail, useMemories, useProfile, type Profile } from "@/lib/client/queries";
import { timeAgo } from "./format";
import { profileInput } from "@/lib/validators";
import { ThemeToggle } from "./theme-toggle";
import { Button, Card, FieldError, Label, cx, inputCls, textareaCls } from "./ui";

const SEND = "https://www.googleapis.com/auth/gmail.send";
const MODIFY = "https://www.googleapis.com/auth/gmail.modify";

export function Settings() {
  const profile = useProfile();
  return (
    <div>
      <h1 className="display text-[clamp(2.4rem,5vw,3.6rem)]">Profile</h1>
      <p className="mt-2 max-w-[60ch] text-[16px] text-muted">What AI drafts know about you, and what Joblessly can do with your Gmail.</p>
      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
          {profile.data ? <ProfileForm initial={profile.data} /> : <Card variant="soft" className="h-96" />}
          <Memories />
        </div>
        <div className="flex flex-col gap-4">
          <GmailPanel />
          <Card className="p-6">
            <h2 className="text-[17px] font-semibold">Appearance</h2>
            <p className="mt-1 text-[14px] text-muted">System follows your device.</p>
            <ThemeToggle showLabels className="mt-4" />
          </Card>
        </div>
      </div>
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <fieldset className="grid gap-4 border-t border-line pt-6 first:border-t-0 first:pt-0 md:grid-cols-[200px_minmax(0,1fr)] md:gap-8">
      <legend className="sr-only">{title}</legend>
      <div>
        <p className="text-[16px] font-semibold">{title}</p>
        <p className="mt-1 text-[13px] text-muted">{hint}</p>
      </div>
      <div className="min-w-0 space-y-4">{children}</div>
    </fieldset>
  );
}

function ProfileForm({ initial }: { initial: Profile }) {
  const qc = useQueryClient();
  const [saved, setSaved] = useState(false);
  const form = useForm({
    defaultValues: initial,
    validators: { onSubmit: profileInput },
    onSubmit: async ({ value }) => {
      await api("/api/profile", { method: "PUT", json: value });
      qc.setQueryData(keys.profile, value);
      setSaved(true);
    },
  });

  const text = (name: "headline" | "targetRoles", label: string, placeholder: string) => (
    <form.Field name={name}>
      {(f) => (
        <div>
          <Label htmlFor={name}>{label}</Label>
          <input id={name} className={inputCls} placeholder={placeholder} value={f.state.value} onChange={(e) => { setSaved(false); f.handleChange(e.target.value); }} />
          <FieldError>{f.state.meta.errors[0]?.message}</FieldError>
        </div>
      )}
    </form.Field>
  );

  const fileRef = useRef<HTMLInputElement>(null);
  const [upload, setUpload] = useState<{ busy: boolean; msg?: string; error?: string }>({ busy: false });
  const [over, setOver] = useState(false);

  async function readResume(file: File) {
    setUpload({ busy: true });
    const body = new FormData();
    body.set("file", file);
    try {
      const r = await api<{ resumeText: string; headline: string; targetRoles: string; signature: string; facts: number }>("/api/profile/resume", { method: "POST", body });
      form.setFieldValue("resumeText", r.resumeText);
      if (r.headline) form.setFieldValue("headline", r.headline);
      if (r.targetRoles) form.setFieldValue("targetRoles", r.targetRoles);
      if (r.signature) form.setFieldValue("signature", r.signature);
      setSaved(false);
      setUpload({ busy: false, msg: r.headline ? `Profile filled in from your resume${r.facts ? `, and ${r.facts} facts saved to memory` : ""}. Edit anything, then save.` : "Resume saved. Add a headline and roles, then save." });
      qc.invalidateQueries({ queryKey: keys.memories });
      qc.invalidateQueries({ queryKey: keys.usage });
    } catch (e) {
      setUpload({ busy: false, error: e instanceof Error ? e.message : "Upload failed. Try again." });
    }
  }

  return (
    <Card className="p-6 md:p-8">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const f = e.dataTransfer.files[0];
          if (f) void readResume(f);
        }}
        className={cx("mb-8 flex flex-col items-start gap-4 rounded-[20px] border-2 border-dashed p-5 transition-colors sm:flex-row sm:items-center", over ? "border-brand bg-paper" : "border-line-strong")}
      >
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-semibold">Fill this in from your resume</p>
          <p className="mt-0.5 text-[13px] text-muted">Drop a PDF, Word or text file. AI writes your headline, roles and signature, and remembers your projects for emails. Uses 1 AI credit.</p>
        </div>
        <input ref={fileRef} type="file" accept=".pdf,.docx,.txt,.md" className="sr-only" id="resume-file" onChange={(e) => e.target.files?.[0] && readResume(e.target.files[0])} />
        <Button className="h-11 shrink-0" disabled={upload.busy} onClick={() => fileRef.current?.click()}>
          {upload.busy ? "Reading resume…" : "Upload resume"}
        </Button>
      </div>
      {upload.msg && <p className="-mt-5 mb-6 text-[14px] font-semibold text-brand" role="status">{upload.msg}</p>}
      {upload.error && <p className="-mt-5 mb-6 text-[14px] font-semibold" role="alert">{upload.error}</p>}
      <form
        className="space-y-6"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void form.handleSubmit();
        }}
      >
        <Section title="About you" hint="One line each. Drafts open with this.">
        {text("headline", "Headline", "Backend developer, 2 years, Node.js and Postgres")}
        {text("targetRoles", "Roles you want", "Backend engineer, SDE 1, platform engineer")}
        </Section>
        <Section title="Resume" hint="Plain text is fine. AI drafts use only what you write here.">
        <form.Field name="resumeText">
          {(f) => (
            <div>
              <Label htmlFor="resume">Resume</Label>
              <textarea id="resume" rows={10} className={textareaCls} placeholder="Paste your resume as plain text" value={f.state.value} onChange={(e) => { setSaved(false); f.handleChange(e.target.value); }} />
              <p className="tabular mt-1 text-[12px] text-muted">{f.state.value.length.toLocaleString("en-IN")} / 12,000 characters</p>
              <FieldError>{f.state.meta.errors[0]?.message}</FieldError>
            </div>
          )}
        </form.Field>
        </Section>
        <Section title="Emails" hint="Added to the end of every email, and when to nudge.">
        <form.Field name="signature">
          {(f) => (
            <div>
              <Label htmlFor="sig">Email signature</Label>
              <textarea id="sig" rows={3} className={textareaCls} placeholder={"Your name\nYour phone number\nlinkedin.com/in/you"} value={f.state.value} onChange={(e) => { setSaved(false); f.handleChange(e.target.value); }} />
            </div>
          )}
        </form.Field>
        <form.Field name="followUpDays">
          {(f) => (
            <div>
              <Label htmlFor="fud">Remind me to follow up after</Label>
              <div className="flex items-center gap-2">
                <input id="fud" type="number" min={1} max={30} className={cx(inputCls, "!w-20 shrink-0")} value={f.state.value} onChange={(e) => { setSaved(false); f.handleChange(Number(e.target.value)); }} />
                <span className="text-[14px] text-muted">days without a reply</span>
              </div>
              <FieldError>{f.state.meta.errors[0]?.message}</FieldError>
            </div>
          )}
        </form.Field>
        </Section>
        <div className="flex items-center gap-3 border-t border-line pt-6">
          <form.Subscribe selector={(s) => s.isSubmitting}>
            {(busy) => <Button type="submit" size="lg" disabled={busy}>{busy ? "Saving…" : "Save profile"}</Button>}
          </form.Subscribe>
          {saved && <span className="text-[14px] font-semibold" role="status">Profile saved</span>}
        </div>
      </form>
    </Card>
  );
}

const SOURCE: Record<string, string> = { resume: "From resume", note: "From a draft note", outcome: "From a reply", manual: "Added by you" };

function Memories() {
  const qc = useQueryClient();
  const { data } = useMemories();
  const [text, setText] = useState("");
  const add = useMutation({
    mutationFn: () => api("/api/memories", { method: "POST", json: { content: text } }),
    onSuccess: () => {
      setText("");
      qc.invalidateQueries({ queryKey: keys.memories });
    },
  });
  const del = useMutation({
    mutationFn: (id: string) => api(`/api/memories/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.memories }),
  });

  return (
    <Card className="p-6 md:p-8">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[20px] font-semibold">What drafts remember</h2>
        {data && <span className="tabular text-[13px] text-muted">{data.length} saved</span>}
      </div>
      <p className="mt-1 max-w-[62ch] text-[14px] text-muted">
        Facts from your resume, notes you give drafts, and how companies replied. Each email uses only the ones that fit that company. Delete anything that&rsquo;s wrong.
      </p>
      <form
        className="mt-5 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim().length >= 4) add.mutate();
        }}
      >
        <label htmlFor="mem" className="sr-only">Add something to remember</label>
        <input id="mem" className={inputCls} placeholder="I can join in 2 weeks, and I am open to relocating to Pune" value={text} onChange={(e) => setText(e.target.value)} />
        <Button type="submit" tone="outline" className="h-11 shrink-0" disabled={add.isPending || text.trim().length < 4}>Remember</Button>
      </form>
      <FieldError>{add.error?.message}</FieldError>
      <ul className="mt-5 divide-y divide-line border-y border-line">
        {data?.length === 0 && <li className="py-6 text-[14px] text-muted">Nothing yet. Upload your resume above to start.</li>}
        {data?.map((m) => (
          <li key={m.id} className="flex items-start gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-[14.5px]">{m.content}</p>
              <p className="mt-0.5 text-[12px] text-muted">{SOURCE[m.source]}, {timeAgo(m.createdAt)}</p>
            </div>
            <button className="shrink-0 text-[13px] font-semibold text-muted hover:text-ink" disabled={del.isPending} onClick={() => del.mutate(m.id)} aria-label={`Forget: ${m.content}`}>
              Forget
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Row({ on, title, hint, action }: { on: boolean; title: string; hint: string; action: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span aria-hidden className={cx("mt-1 grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold", on ? "bg-brand text-on-brand" : "border border-line-strong")}>{on ? "✓" : ""}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold">{title}</p>
        <p className="mt-0.5 text-[13px] text-muted">{hint}</p>
        <div className="mt-2.5">{action}</div>
      </div>
    </li>
  );
}

function GmailPanel() {
  const { data: g } = useGmail();
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  const link = async (scopes: string[]) => {
    setError(null);
    const res = await authClient.linkSocial({ provider: "google", scopes, callbackURL: "/app/settings#gmail" });
    if (res.error) setError(res.error.message ?? "Google didn't connect. Try again.");
  };
  const toggle = useMutation({
    mutationFn: (enabled: boolean) => api("/api/inbox/enable", { method: "POST", json: { enabled } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.gmail }),
    onError: (e) => setError(e.message),
  });
  const disconnect = useMutation({
    mutationFn: () => api("/api/gmail/disconnect", { method: "POST" }),
    onSuccess: () => {
      setConfirm(false);
      qc.invalidateQueries({ queryKey: keys.gmail });
      qc.invalidateQueries({ queryKey: ["inbox"] });
    },
    onError: (e) => setError(e.message),
  });

  return (
    <Card id="gmail" className="scroll-mt-24 p-6">
      <h2 className="text-[17px] font-semibold">Gmail</h2>
      {!g ? null : !g.googleConfigured ? (
        <p className="mt-2 text-[14px] text-muted">Google sign-in isn&rsquo;t set up on this server yet.</p>
      ) : (
        <>
          <ul className="mt-4 space-y-5">
            <Row
              on={g.canSend}
              title="Send emails you approve"
              hint="Sends only when you press Send. Can't read your mail."
              action={g.canSend ? <span className="text-[13px] font-semibold text-brand">Connected</span> : <Button tone="outline" className="h-9 text-[13px]" onClick={() => link([SEND])}>Connect Gmail</Button>}
            />
            <Row
              on={g.inboxSyncEnabled}
              title="Sort company replies"
              hint="Checks the last 2 days every 10 minutes. Labels replies, archives newsletters. Never deletes."
              action={
                !g.canRead ? (
                  <Button tone="outline" className="h-9 text-[13px]" onClick={() => link([SEND, MODIFY])}>Allow inbox access</Button>
                ) : (
                  <label className="flex items-center gap-2.5 text-[13px] font-semibold">
                    <input type="checkbox" className="size-4 accent-[var(--color-brand)]" checked={g.inboxSyncEnabled} disabled={toggle.isPending} onChange={(e) => toggle.mutate(e.target.checked)} />
                    {g.inboxSyncEnabled ? "On" : "Turn on"}
                  </label>
                )
              }
            />
          </ul>
          <div className="mt-6 rounded-[16px] bg-paper p-4 text-[13px] text-muted">
            <p className="font-semibold text-ink">What we keep</p>
            <p className="mt-1">Full emails stay in Gmail. For mail we sort, we keep only the sender, subject and Gmail&rsquo;s one-line preview. We never store attachments or your password.</p>
          </div>
          {(g.canSend || g.canRead) &&
            (confirm ? (
              <div className="mt-4 rounded-[16px] border border-brand p-4 text-[13px]">
                <p className="font-semibold">Disconnect Gmail and delete the sorted mail data we keep?</p>
                <div className="mt-3 flex gap-2">
                  <Button className="h-9 text-[13px]" disabled={disconnect.isPending} onClick={() => disconnect.mutate()}>{disconnect.isPending ? "Removing…" : "Disconnect and delete"}</Button>
                  <Button tone="ghost" className="h-9 text-[13px]" onClick={() => setConfirm(false)}>Keep connected</Button>
                </div>
              </div>
            ) : (
              <button className="mt-4 text-[13px] font-semibold text-muted underline underline-offset-4 hover:text-ink" onClick={() => setConfirm(true)}>
                Disconnect Gmail and delete mail data
              </button>
            ))}
        </>
      )}
      {error && <p className="mt-4 text-[13px] font-semibold" role="alert">{error}</p>}
    </Card>
  );
}
