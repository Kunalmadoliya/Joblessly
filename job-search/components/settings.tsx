"use client";

import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { useRef, useState } from "react";
import { authClient, useSession } from "@/lib/auth-client";
import { api } from "@/lib/client/api";
import { keys, useGmail, useMemories, useProfile, type Profile, type ProfileFields } from "@/lib/client/queries";
import { uploadResume } from "@/lib/client/resume-upload";
import { timeAgo } from "./format";
import { profileInput } from "@/lib/validators";
import { EASE_OUT, Segmented } from "./motion";
import { ThemeToggle } from "./theme-toggle";
import { Button, Card, Empty, FieldError, Label, PageHeader, Panel, cx, inputCls, textareaCls } from "./ui";

const SEND = "https://www.googleapis.com/auth/gmail.send";
const MODIFY = "https://www.googleapis.com/auth/gmail.modify";

export function Settings() {
  const profile = useProfile();
  return (
    <div>
      <PageHeader title="Profile" description="What AI drafts know about you. Check it once; every email uses it." />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
          {profile.data ? <ProfileCard profile={profile.data} /> : <Card variant="soft" className="h-96 animate-pulse motion-reduce:animate-none" />}
          <Memories />
        </div>
        <div className="flex flex-col gap-4">
          <GmailPanel />
          <Panel title="Appearance" description="System follows your device.">
            <ThemeToggle showLabels />
          </Panel>
        </div>
      </div>
    </div>
  );
}

const fieldsOf = (p: Profile): ProfileFields => ({
  headline: p.headline,
  resumeText: p.resumeText,
  targetRoles: p.targetRoles,
  signature: p.signature,
  followUpDays: p.followUpDays,
});

const isEmpty = (p: Profile) => !p.headline && !p.targetRoles && !p.resumeText && !p.signature;

/** Shows what's saved; Edit swaps in the form. An empty profile starts with the resume upload. */
function ProfileCard({ profile }: { profile: Profile }) {
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const { inputRef, ...resume } = useResumeUpload((msg) => {
    setEditing(false);
    setNote(msg);
  });

  return (
    <Panel className="overflow-hidden">
      <input ref={inputRef} type="file" accept=".pdf,.docx,.txt,.md" className="sr-only" id="resume-file" onChange={(e) => e.target.files?.[0] && resume.read(e.target.files[0])} />
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={editing ? "edit" : isEmpty(profile) ? "empty" : "view"}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.18, ease: EASE_OUT }}
        >
          {editing ? (
            <ProfileForm
              initial={fieldsOf(profile)}
              onDone={(saved) => {
                setEditing(false);
                setNote(saved ? "Profile saved." : null);
              }}
            />
          ) : isEmpty(profile) ? (
            <StartProfile resume={resume} onManual={() => setEditing(true)} />
          ) : (
            <ProfileView profile={profile} resume={resume} onEdit={() => { setNote(null); setEditing(true); }} />
          )}
        </motion.div>
      </AnimatePresence>
      <AnimatePresence>
        {(note || resume.error) && (
          <motion.p
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className={cx("text-[14px] font-semibold", resume.error ? "text-ink" : "text-brand")}
            role={resume.error ? "alert" : "status"}
          >
            <span className="block pt-5">{resume.error ?? note}</span>
          </motion.p>
        )}
      </AnimatePresence>
    </Panel>
  );
}

type ResumeUpload = Omit<ReturnType<typeof useResumeUpload>, "inputRef">;

/** Uploads a resume; the server saves the text and fills any empty fields. */
function useResumeUpload(onRead: (msg: string) => void) {
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function read(file: File) {
    setBusy(true);
    setError(null);
    try {
      const r = await uploadResume(file);
      await qc.invalidateQueries({ queryKey: keys.profile });
      qc.invalidateQueries({ queryKey: keys.memories });
      qc.invalidateQueries({ queryKey: keys.usage });
      onRead(r.facts ? `Resume read. ${r.facts} facts saved for your emails.` : "Resume read and saved.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed. Try again.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }
  return { inputRef, busy, error, read, pick: () => inputRef.current?.click() };
}

function StartProfile({ resume, onManual }: { resume: ResumeUpload; onManual: () => void }) {
  const [over, setOver] = useState(false);
  return (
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
        if (f) void resume.read(f);
      }}
      className={cx("rounded-[20px] border-2 border-dashed px-6 py-12 text-center transition-colors", over ? "border-brand bg-paper" : "border-line-strong")}
    >
      <p className="display text-[26px]">Start with your resume</p>
      <p className="mx-auto mt-2 max-w-md text-[14px] text-muted">
        Drop a PDF, Word or text file. AI fills in your headline, roles and signature, and saves your projects for emails. Uses 1 AI action.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <Button className="h-11" disabled={resume.busy} onClick={resume.pick}>
          {resume.busy ? "Reading resume…" : "Upload resume"}
        </Button>
        <Button tone="ghost" className="h-11" disabled={resume.busy} onClick={onManual}>
          Fill it in yourself
        </Button>
      </div>
    </div>
  );
}

function ProfileView({ profile, resume, onEdit }: { profile: Profile; resume: ResumeUpload; onEdit: () => void }) {
  const { data: session } = useSession();
  const name = session?.user.name ?? "";
  const roles = profile.targetRoles.split(/[,\n]/).map((r) => r.trim()).filter(Boolean);
  const missing = [!profile.headline && "a headline", !roles.length && "the roles you want", !profile.resumeText && "your resume"].filter(Boolean) as string[];

  return (
    <div>
      <div className="flex flex-wrap items-start gap-4">
        <span aria-hidden className="display grid size-14 shrink-0 place-items-center rounded-full bg-brand text-[24px] text-on-brand">
          {(name.trim()[0] ?? "?").toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="display text-[26px] leading-tight">{name || "You"}</p>
          <p className={cx("mt-1 text-[15px]", !profile.headline && "text-muted")}>{profile.headline || "No headline yet"}</p>
        </div>
        <Button tone="outline" size="sm" onClick={onEdit}>Edit profile</Button>
      </div>

      {missing.length > 0 && (
        <p className="mt-5 rounded-[14px] bg-paper px-4 py-3 text-[13.5px]">
          Add {missing.join(" and ")} so drafts can say more about you.{" "}
          <button className="font-semibold underline underline-offset-4" onClick={onEdit}>Add now</button>
        </p>
      )}

      <Block title="Roles you want">
        {roles.length ? (
          <ul className="flex flex-wrap gap-2">
            {roles.map((r) => (
              <li key={r} className="rounded-full bg-paper px-3 py-1.5 text-[13.5px] font-semibold">{r}</li>
            ))}
          </ul>
        ) : (
          <Empty>None yet.</Empty>
        )}
      </Block>

      <dl className="mt-6 grid gap-px overflow-hidden rounded-[16px] border border-line bg-line sm:grid-cols-3">
        <Fact label="Resume">
          {profile.resumeFile ? (
            <>
              <span className="block truncate" title={profile.resumeFile.name}>{profile.resumeFile.name}</span>
              <span className="text-[12.5px] font-normal text-muted">Read {timeAgo(profile.resumeFile.uploadedAt)}</span>
            </>
          ) : profile.resumeText ? (
            "Pasted as text"
          ) : (
            <span className="text-muted">Not added</span>
          )}
          <button className="mt-1.5 block text-[12.5px] font-semibold text-muted underline underline-offset-4 hover:text-ink disabled:no-underline" disabled={resume.busy} onClick={resume.pick}>
            {resume.busy ? "Reading resume…" : profile.resumeFile ? "Upload a new one" : "Upload resume"}
          </button>
        </Fact>
        <Fact label="Follow-up reminder">
          After {profile.followUpDays} {profile.followUpDays === 1 ? "day" : "days"}
          <span className="block text-[12.5px] font-normal text-muted">with no reply</span>
        </Fact>
        <Fact label="Last saved">
          {profile.updatedAt ? timeAgo(profile.updatedAt) : "Never"}
        </Fact>
      </dl>

      <Block title="How your emails end">
        {profile.signature ? (
          <div className="rounded-[14px] border border-line px-4 py-3">
            <p className="text-[13px] text-muted">…looking forward to hearing from you.</p>
            <p className="mt-2 whitespace-pre-line text-[14px]">{profile.signature}</p>
          </div>
        ) : (
          <Empty>No signature yet. Emails end with your name only.</Empty>
        )}
      </Block>

      <Block title="Resume text drafts read">
        {profile.resumeText ? <ResumePreview text={profile.resumeText} /> : <Empty>Nothing yet. Upload your resume or paste it in Edit profile.</Empty>}
      </Block>
    </div>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h3 className="mb-2.5 text-[13px] font-semibold text-muted">{title}</h3>
      {children}
    </section>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 bg-sheet px-4 py-3.5">
      <dt className="text-[12.5px] text-muted">{label}</dt>
      <dd className="mt-1 text-[14.5px] font-semibold">{children}</dd>
    </div>
  );
}

function ResumePreview({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const words = text.trim().split(/\s+/).length;
  const long = text.length > 600;
  return (
    <div>
      <motion.div
        initial={false}
        animate={{ height: open || !long ? "auto" : 168 }}
        transition={{ duration: 0.3, ease: EASE_OUT }}
        className="relative overflow-hidden rounded-[14px] bg-paper"
      >
        <p className="whitespace-pre-line px-4 py-3.5 text-[13.5px] leading-relaxed">{text}</p>
        {long && !open && <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-paper to-transparent" />}
      </motion.div>
      <div className="mt-2 flex items-center justify-between text-[12.5px] text-muted">
        <span className="tabular">{words.toLocaleString("en-IN")} words</span>
        {long && (
          <button className="font-semibold underline underline-offset-4 hover:text-ink" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            {open ? "Show less" : "Show all"}
          </button>
        )}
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

function ProfileForm({ initial, onDone }: { initial: ProfileFields; onDone: (saved: boolean) => void }) {
  const qc = useQueryClient();
  const form = useForm({
    defaultValues: initial,
    validators: { onSubmit: profileInput },
    onSubmit: async ({ value }) => {
      await api("/api/profile", { method: "PUT", json: value });
      await qc.invalidateQueries({ queryKey: keys.profile });
      onDone(true);
    },
  });

  const text = (name: "headline" | "targetRoles", label: string, placeholder: string) => (
    <form.Field name={name}>
      {(f) => (
        <div>
          <Label htmlFor={name}>{label}</Label>
          <input id={name} className={inputCls} placeholder={placeholder} value={f.state.value} onChange={(e) => f.handleChange(e.target.value)} />
          <FieldError>{f.state.meta.errors[0]?.message}</FieldError>
        </div>
      )}
    </form.Field>
  );

  return (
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
              <textarea id="resume" rows={10} className={textareaCls} placeholder="Paste your resume as plain text" value={f.state.value} onChange={(e) => f.handleChange(e.target.value)} />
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
              <textarea id="sig" rows={3} className={textareaCls} placeholder={"Your name\nYour phone number\nlinkedin.com/in/you"} value={f.state.value} onChange={(e) => f.handleChange(e.target.value)} />
            </div>
          )}
        </form.Field>
        <form.Field name="followUpDays">
          {(f) => (
            <div>
              <Label htmlFor="fud">Remind me to follow up after</Label>
              <div className="flex items-center gap-2">
                <input id="fud" type="number" min={1} max={30} className={cx(inputCls, "!w-20 shrink-0")} value={f.state.value} onChange={(e) => f.handleChange(Number(e.target.value))} />
                <span className="text-[14px] text-muted">days without a reply</span>
              </div>
              <FieldError>{f.state.meta.errors[0]?.message}</FieldError>
            </div>
          )}
        </form.Field>
      </Section>
      <div className="flex items-center gap-2 border-t border-line pt-6">
        <form.Subscribe selector={(s) => s.isSubmitting}>
          {(busy) => <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save profile"}</Button>}
        </form.Subscribe>
        <Button type="button" tone="ghost" onClick={() => onDone(false)}>Cancel</Button>
      </div>
    </form>
  );
}

const SOURCE: Record<string, string> = { resume: "From resume", note: "From draft notes", outcome: "From replies", manual: "Added by you" };
type Filter = "all" | keyof typeof SOURCE;

function Memories() {
  const qc = useQueryClient();
  const { data } = useMemories();
  const [text, setText] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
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

  const counts = new Map<string, number>();
  for (const m of data ?? []) counts.set(m.source, (counts.get(m.source) ?? 0) + 1);
  const options = [
    { value: "all" as Filter, label: <>All <span className="tabular opacity-60">{data?.length ?? 0}</span></> },
    ...Object.keys(SOURCE)
      .filter((s) => counts.has(s))
      .map((s) => ({ value: s as Filter, label: <>{SOURCE[s]} <span className="tabular opacity-60">{counts.get(s)}</span></> })),
  ];
  const shown = (data ?? []).filter((m) => filter === "all" || m.source === filter);

  return (
    <Panel title="What drafts remember" description="Facts from your resume, your notes and company replies. Each email uses only what fits that company. Forget anything that's wrong.">
      <form
        className="flex gap-2"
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

      {options.length > 2 && (
        <Segmented label="Filter memories" role="tablist" options={options} value={filter} onChange={setFilter} className="mt-5 flex-wrap" pillClassName="bg-paper" activeClassName="text-ink" />
      )}

      <ul className="mt-4 divide-y divide-line border-y border-line">
        {data?.length === 0 && <li className="py-6"><Empty>Nothing yet. Upload your resume above to start.</Empty></li>}
        <AnimatePresence initial={false}>
          {shown.map((m) => (
            <motion.li
              key={m.id}
              layout="position"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="flex items-start gap-3 overflow-hidden py-3"
            >
              <div className="min-w-0 flex-1">
                <p className="text-[14.5px]">{m.content}</p>
                <p className="mt-0.5 text-[12px] text-muted">{SOURCE[m.source]}, {timeAgo(m.createdAt)}</p>
              </div>
              <button className="shrink-0 text-[13px] font-semibold text-muted hover:text-ink" disabled={del.isPending} onClick={() => del.mutate(m.id)} aria-label={`Forget: ${m.content}`}>
                Forget
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </Panel>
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
    <Panel id="gmail" className="scroll-mt-24" title="Gmail" description="Joblessly only does what you turn on here.">
      {!g ? null : !g.googleConfigured ? (
        <Empty>Google sign-in isn&rsquo;t set up on this server yet.</Empty>
      ) : (
        <>
          <ul className="space-y-5">
            <Row
              on={g.canSend}
              title="Send emails you approve"
              hint="Sends only when you press Send. Can't read your mail."
              action={g.canSend ? <span className="text-[13px] font-semibold text-brand">Connected</span> : <Button tone="outline" size="sm" onClick={() => link([SEND])}>Connect Gmail</Button>}
            />
            <Row
              on={g.inboxSyncEnabled}
              title="Sort company replies"
              hint="Checks the last 2 days every 10 minutes. Labels replies, archives newsletters. Never deletes."
              action={
                !g.canRead ? (
                  <Button tone="outline" size="sm" onClick={() => link([SEND, MODIFY])}>Allow inbox access</Button>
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
                  <Button size="sm" disabled={disconnect.isPending} onClick={() => disconnect.mutate()}>{disconnect.isPending ? "Removing…" : "Disconnect and delete"}</Button>
                  <Button tone="ghost" size="sm" onClick={() => setConfirm(false)}>Keep connected</Button>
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
    </Panel>
  );
}
