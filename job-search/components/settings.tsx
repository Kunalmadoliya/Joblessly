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
import { Button, Card, Empty, FieldError, Label, PageHeader, Panel, cx, inputCls, textareaCls } from "./ui";

const SEND = "https://www.googleapis.com/auth/gmail.send";
const MODIFY = "https://www.googleapis.com/auth/gmail.modify";

export function Settings() {
  const profile = useProfile();
  return profile.data ? (
    <ProfileCard profile={profile.data} />
  ) : (
    <div className="space-y-5">
      <Card variant="soft" className="h-64 animate-pulse motion-reduce:animate-none" />
      <Card variant="soft" className="h-80 animate-pulse motion-reduce:animate-none" />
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
  const mode = editing ? "edit" : isEmpty(profile) ? "empty" : "view";

  return (
    <div>
      <input ref={inputRef} type="file" accept=".pdf,.docx,.txt,.md" className="sr-only" id="resume-file" onChange={(e) => e.target.files?.[0] && resume.read(e.target.files[0])} />
      <AnimatePresence>
        {(note || resume.error) && (
          <motion.p
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className={cx("mb-4 inline-flex rounded-full px-4 py-2 text-[13px] font-medium", resume.error ? "border border-line-strong bg-sheet" : "bg-brand-tint text-brand")}
            role={resume.error ? "alert" : "status"}
          >
            {resume.error ?? note}
          </motion.p>
        )}
      </AnimatePresence>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={mode} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18, ease: EASE_OUT }}>
          {mode === "view" ? (
            <ProfileView profile={profile} resume={resume} onEdit={() => { setNote(null); setEditing(true); }} />
          ) : (
            <div className="space-y-5">
              <PageHeader title="Profile" description="What AI uses when it writes your emails." />
              <Panel className="p-6 md:p-8">
                {mode === "edit" ? (
                  <ProfileForm
                    initial={fieldsOf(profile)}
                    onDone={(saved) => {
                      setEditing(false);
                      setNote(saved ? "Profile saved." : null);
                    }}
                  />
                ) : (
                  <StartProfile resume={resume} onManual={() => setEditing(true)} />
                )}
              </Panel>
              {mode === "empty" && <Memories />}
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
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
      className={cx("rounded-[16px] border border-dashed px-6 py-10 text-center transition-colors", over ? "border-brand bg-brand-tint" : "border-line-strong")}
    >
      <p className="font-display text-[22px] font-semibold tracking-[-0.02em]">Start with your resume</p>
      <p className="mx-auto mt-2 max-w-md text-[14px] text-muted">
        Drop a PDF or Word file and AI fills in your profile. Uses 1 AI action.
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
  const memories = useMemories().data?.length ?? 0;
  const name = session?.user.name ?? "";
  const roles = splitRoles(profile.targetRoles);
  const checks = [
    { done: !!profile.headline, label: "Headline" },
    { done: roles.length > 0, label: "Roles you want" },
    { done: !!profile.resumeText, label: "Resume" },
    { done: !!profile.signature, label: "Email sign-off" },
    { done: memories >= 3, label: "3 facts AI remembers" },
  ];
  const score = Math.round((checks.filter((c) => c.done).length / checks.length) * 100);

  return (
    <div className="space-y-5">
      {/* The profile itself: cover, face, name and what you do. */}
      <section className="overflow-hidden rounded-card border border-line bg-sheet shadow-[0_1px_2px_rgb(16_32_52/0.04)]">
        <div aria-hidden className="h-24 bg-[linear-gradient(120deg,var(--color-brand-tint),color-mix(in_srgb,var(--color-brand)_22%,var(--color-sheet))_55%,var(--color-brand-tint))] md:h-32" />
        <div className="px-6 pb-6 md:px-8 md:pb-7">
          <div className="-mt-10 flex flex-wrap items-end justify-between gap-4 md:-mt-12">
            <span aria-hidden className="grid size-20 place-items-center rounded-full bg-brand font-display text-[30px] font-semibold text-on-brand ring-4 ring-sheet md:size-24 md:text-[36px]">
              {(name.trim()[0] ?? "?").toUpperCase()}
            </span>
            <div className="flex gap-2">
              <Button tone="outline" size="sm" disabled={resume.busy} onClick={resume.pick}>{resume.busy ? "Reading…" : "Upload resume"}</Button>
              <Button size="sm" onClick={onEdit}>Edit profile</Button>
            </div>
          </div>
          <h1 className="mt-4 font-display text-[26px] font-semibold leading-tight tracking-[-0.03em]">{name || "You"}</h1>
          <p className={cx("mt-1 max-w-[60ch] text-[15px]", profile.headline ? "text-ink-soft" : "text-muted")}>
            {profile.headline || <button className="text-brand hover:underline" onClick={onEdit}>Add a headline</button>}
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-[12.5px] text-muted">
            {session?.user.email && <Chip>{session.user.email}</Chip>}
            <Chip>Follow up after {profile.followUpDays} {profile.followUpDays === 1 ? "day" : "days"}</Chip>
            {profile.updatedAt && <Chip>Updated {timeAgo(profile.updatedAt)}</Chip>}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-5">
          <RolesCard profile={profile} roles={roles} />
          <Panel title="Resume" aside={<button className="font-medium text-brand hover:underline disabled:opacity-60" disabled={resume.busy} onClick={resume.pick}>{resume.busy ? "Reading…" : "Replace"}</button>}>
            {profile.resumeText ? (
              <>
                <div className="flex items-center gap-3">
                  <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-brand-tint text-[11px] font-semibold uppercase text-brand">
                    {profile.resumeFile?.name.split(".").pop()?.slice(0, 4) ?? "txt"}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-medium">{profile.resumeFile?.name ?? "Pasted as text"}</p>
                    {profile.resumeFile && <p className="text-[12.5px] text-muted">Read {timeAgo(profile.resumeFile.uploadedAt)}</p>}
                  </div>
                </div>
                <ResumePreview text={profile.resumeText} />
              </>
            ) : (
              <Empty>No resume yet. Upload one and AI fills in your profile.</Empty>
            )}
          </Panel>
          <Panel title="How your emails end" aside={<button className="font-medium text-brand hover:underline" onClick={onEdit}>Edit</button>}>
            {profile.signature ? (
              <p className="whitespace-pre-line border-l-2 border-brand/40 pl-4 text-[14px] leading-relaxed text-ink-soft">{profile.signature}</p>
            ) : (
              <Empty>Not set. Emails end with your name.</Empty>
            )}
          </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="Profile strength" aside={<span className="tabular font-semibold text-ink">{score}%</span>}>
            <div className="h-2 overflow-hidden rounded-full bg-paper">
              <motion.div className={cx("h-full origin-left rounded-full", score === 100 ? "bg-good" : "bg-brand")} initial={{ scaleX: 0 }} animate={{ scaleX: score / 100 }} transition={{ duration: 0.7, ease: EASE_OUT }} />
            </div>
            {score === 100 ? (
              <p className="mt-4 text-[14px] text-muted">Complete. Drafts have everything they need.</p>
            ) : (
            <ul className="mt-4 space-y-2.5 text-[14px]">
              {checks.map((c) => (
                <li key={c.label} className={cx("flex items-center gap-2.5", c.done ? "text-ink-soft" : "text-muted")}>
                  <span aria-hidden className={cx("grid size-5 shrink-0 place-items-center rounded-full text-[11px]", c.done ? "bg-good/15 text-good" : "border border-dashed border-line-strong")}>{c.done ? "✓" : ""}</span>
                  {c.label}
                  <span className="sr-only">{c.done ? "done" : "missing"}</span>
                </li>
              ))}
            </ul>
            )}
          </Panel>
          <Memories />
        </div>
      </div>
    </div>
  );
}

const splitRoles = (s: string) => s.split(/[,\n]/).map((r) => r.trim()).filter(Boolean);

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex h-7 items-center rounded-full border border-line bg-paper/60 px-3">{children}</span>;
}

/** Roles you want, edited right here: remove with ×, add with the field. */
function RolesCard({ profile, roles }: { profile: Profile; roles: string[] }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState("");
  const save = useMutation({
    mutationFn: (next: string[]) => api("/api/profile", { method: "PUT", json: { ...fieldsOf(profile), targetRoles: next.join(", ") } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.profile }),
  });
  const add = () => {
    const r = draft.trim();
    if (!r || roles.some((x) => x.toLowerCase() === r.toLowerCase())) return setDraft("");
    save.mutate([...roles, r], { onSuccess: () => setDraft("") });
  };
  const tooLong = [...roles, draft.trim()].join(", ").length > 300;

  return (
    <Panel title="Roles you want" description="Drafts are written for these roles.">
      <ul className="flex flex-wrap gap-2">
        <AnimatePresence initial={false}>
          {roles.map((r) => (
            <motion.li
              key={r}
              layout
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
              className="inline-flex h-9 items-center gap-1 rounded-full border border-line bg-paper pl-3.5 pr-1 text-[13.5px] font-medium"
            >
              {r}
              <button
                aria-label={`Remove ${r}`}
                disabled={save.isPending}
                onClick={() => save.mutate(roles.filter((x) => x !== r))}
                className="grid size-7 place-items-center rounded-full text-muted transition-colors hover:bg-line hover:text-ink"
              >
                <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M7 7l10 10M17 7 7 17" /></svg>
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <label htmlFor="add-role" className="sr-only">Add a role</label>
        <input id="add-role" className={inputCls} placeholder="Add a role, like Data Analyst" value={draft} maxLength={80} onChange={(e) => setDraft(e.target.value)} />
        <Button type="submit" tone="outline" className="h-11 shrink-0" disabled={save.isPending || !draft.trim() || tooLong}>Add</Button>
      </form>
      <FieldError>{tooLong ? "That's too many roles. Remove one first." : save.error?.message}</FieldError>
    </Panel>
  );
}

function ResumePreview({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const words = text.trim().split(/\s+/).length;
  return (
    <div className="mt-4 rounded-[12px] border border-line">
      <button
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-[14px] transition-colors hover:bg-paper/60"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="tabular text-muted">Text AI reads, {words.toLocaleString("en-IN")} words</span>
        <span className="font-medium text-brand">{open ? "Hide" : "Show"}</span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25, ease: EASE_OUT }} className="overflow-hidden">
            <p className="max-h-96 overflow-y-auto whitespace-pre-line border-t border-line px-4 py-3 text-[13.5px] leading-relaxed">{text}</p>
          </motion.div>
        )}
      </AnimatePresence>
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
      <Section title="About you" hint="One line each.">
        {text("headline", "Headline", "Backend developer, 2 years, Node.js and Postgres")}
        {text("targetRoles", "Roles you want", "Backend engineer, SDE 1, platform engineer")}
      </Section>
      <Section title="Resume" hint="Plain text is fine.">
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
      <Section title="Emails" hint="Your sign-off, and when to follow up.">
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
  const [all, setAll] = useState(false);
  const matching = (data ?? []).filter((m) => filter === "all" || m.source === filter);
  const shown = all ? matching : matching.slice(0, 5);

  return (
    <Panel title="What AI remembers" description="Facts used in your emails. Remove anything wrong.">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim().length >= 4) add.mutate();
        }}
      >
        <label htmlFor="mem" className="sr-only">Add something to remember</label>
        <input id="mem" className={inputCls} placeholder="I can join in 2 weeks" value={text} onChange={(e) => setText(e.target.value)} />
        <Button type="submit" tone="outline" className="h-11 shrink-0" disabled={add.isPending || text.trim().length < 4}>Add</Button>
      </form>
      <FieldError>{add.error?.message}</FieldError>

      {options.length > 2 && (
        <Segmented label="Filter memories" role="tablist" options={options} value={filter} onChange={setFilter} className="mt-4 flex-wrap" itemClassName="h-8 px-3 text-[13px]" pillClassName="bg-paper" activeClassName="text-ink" />
      )}

      <ul className="mt-4 divide-y divide-line border-t border-line">
        {data?.length === 0 && <li className="py-5"><Empty>Nothing yet. Upload your resume to start.</Empty></li>}
        <AnimatePresence initial={false}>
          {shown.map((m) => (
            <motion.li
              key={m.id}
              layout="position"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="group flex items-start gap-3 overflow-hidden py-3.5"
            >
              <div className="min-w-0 flex-1">
                <p className="text-[14px] leading-snug">{m.content}</p>
                <p className="mt-0.5 text-[12px] text-muted">{SOURCE[m.source]}, {timeAgo(m.createdAt)}</p>
              </div>
              <button className="shrink-0 rounded-full px-2 py-1 text-[12.5px] font-medium text-muted transition-colors hover:bg-paper hover:text-ink lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100" disabled={del.isPending} onClick={() => del.mutate(m.id)} aria-label={`Forget: ${m.content}`}>
                Forget
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      {matching.length > 5 && (
        <button className="mt-2 w-full rounded-full py-2 text-[13px] font-medium text-brand transition-colors hover:bg-brand-tint" onClick={() => setAll((a) => !a)}>
          {all ? "Show less" : `Show all ${matching.length}`}
        </button>
      )}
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

export function GmailPanel() {
  const { data: g } = useGmail();
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  const link = async (scopes: string[]) => {
    setError(null);
    const res = await authClient.linkSocial({ provider: "google", scopes, callbackURL: "/app/account#gmail" });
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
    <Panel id="gmail" className="scroll-mt-24" title="Gmail" description="Turn on only what you need.">
      {!g ? null : !g.googleConfigured ? (
        <Empty>Google sign-in isn&rsquo;t set up on this server yet.</Empty>
      ) : (
        <>
          <ul className="space-y-5">
            <Row
              on={g.canSend}
              title="Send emails you approve"
              hint="Only when you press Send."
              action={g.canSend ? <span className="text-[13px] font-semibold text-brand">Connected</span> : <Button tone="outline" size="sm" onClick={() => link([SEND])}>Connect Gmail</Button>}
            />
            <Row
              on={g.inboxSyncEnabled}
              title="Sort company replies"
              hint="Labels company replies. Never deletes mail."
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
          <p className="mt-5 text-[13px] text-muted">We keep only sender, subject and preview. Never attachments or passwords.</p>
          {(g.canSend || g.canRead) &&
            (confirm ? (
              <div className="mt-4 rounded-[14px] border border-line-strong p-4 text-[13px]">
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
