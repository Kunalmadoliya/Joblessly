"use client";

import { BrandLoader } from "./brand-loader";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { useRef, useState } from "react";
import { authClient, useSession } from "@/lib/auth-client";
import { api } from "@/lib/client/api";
import { keys, useGmail, useMemories, useProfile, type CandidateType, type Profile, type ProfileFields } from "@/lib/client/queries";
import { confirmResume, ResumeNeedsConfirmation, uploadResume } from "@/lib/client/resume-upload";
import { timeAgo } from "./format";
import { profileFormInput } from "@/lib/validators";
import { EASE_OUT, Segmented } from "./motion";
import { Button, Empty, FieldError, Label, PageHeader, Panel, cx, inputCls, textareaCls } from "./ui";

const SEND = "https://www.googleapis.com/auth/gmail.send";
const MODIFY = "https://www.googleapis.com/auth/gmail.modify";

export function Settings() {
  const profile = useProfile();
  return profile.data ? <ProfileCard profile={profile.data} /> : <BrandLoader />;
}

const fieldsOf = (p: Profile): ProfileFields => ({
  headline: p.headline,
  resumeText: p.resumeText,
  targetRoles: p.targetRoles,
  signature: p.signature,
  followUpDays: p.followUpDays,
  phone: p.phone,
  city: p.city,
  currentRole: p.currentRole,
  portfolioUrl: p.portfolioUrl,
  skills: p.skills,
  candidateType: p.candidateType,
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
      <input ref={inputRef} type="file" accept=".pdf,.docx" className="sr-only" id="resume-file" onChange={(e) => e.target.files?.[0] && resume.read(e.target.files[0])} />
      <AnimatePresence>
        {(note || resume.error) && (
          <motion.p
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className={cx("mb-4 inline-flex rounded-[10px] px-4 py-2 text-[13px] font-medium", resume.error ? "border border-line-strong bg-sheet" : "bg-brand-tint text-brand")}
            role={resume.error ? "alert" : "status"}
          >
            {resume.error ?? note}
          </motion.p>
        )}
      </AnimatePresence>
      {resume.unsure && (
        <div role="alert" className="mb-4 rounded-[10px] border border-line-strong bg-sheet px-4 py-3 text-[13px]">
          <p className="font-medium">{resume.unsure.message}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" disabled={resume.busy} onClick={() => void resume.confirm()}>
              {resume.busy ? "Reading…" : "Yes, it's my resume"}
            </Button>
            <Button size="sm" tone="ghost" disabled={resume.busy} onClick={() => { resume.dismiss(); resume.pick(); }}>
              Upload a different file
            </Button>
          </div>
        </div>
      )}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={mode} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18, ease: EASE_OUT }}>
          {mode === "view" ? (
            <ProfileView profile={profile} resume={resume} onEdit={() => { setNote(null); setEditing(true); }} />
          ) : (
            <div className="space-y-5">
              <PageHeader title="Profile" description="What AI uses when it writes your emails." />
              <Panel>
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
  // The resume gate wasn't sure: the user may confirm this upload once.
  const [unsure, setUnsure] = useState<{ resumeId: string; message: string } | null>(null);

  async function run(work: () => Promise<{ facts: number }>) {
    setBusy(true);
    setError(null);
    setUnsure(null);
    try {
      const r = await work();
      await qc.invalidateQueries({ queryKey: keys.profile });
      qc.invalidateQueries({ queryKey: keys.memories });
      qc.invalidateQueries({ queryKey: keys.usage });
      onRead(r.facts ? `Resume read. ${r.facts} facts saved for your emails.` : "Resume read and saved.");
    } catch (e) {
      if (e instanceof ResumeNeedsConfirmation && e.canConfirm) setUnsure({ resumeId: e.resumeId, message: e.message });
      else setError(e instanceof Error ? e.message : "Upload failed. Try again.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }
  const read = (file: File) => run(() => uploadResume(file));
  const confirm = () => unsure && run(() => confirmResume(unsure.resumeId));
  return { inputRef, busy, error, unsure, read, confirm, dismiss: () => setUnsure(null), pick: () => inputRef.current?.click() };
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
      className={cx("well rounded-xl px-6 py-10 text-center outline-2 outline-offset-2 transition-[outline-color]", over ? "outline outline-brand/60" : "outline-transparent")}
    >
      <p className="font-display text-[22px] font-semibold tracking-[-0.02em]">Start with your resume</p>
      <p className="mx-auto mt-2 max-w-md text-[14px] text-muted">
        Drop a PDF or Word file and AI fills in your profile. Uses 1 resume scan.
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
      <section className="surface overflow-hidden rounded-card p-2">
        <div aria-hidden className="aurora h-24 rounded-xl md:h-32" />
        <div className="px-4 pb-4 md:px-5 md:pb-5">
          <div className="-mt-10 flex flex-wrap items-end justify-between gap-4 md:-mt-12">
            <span aria-hidden className="gloss gloss-sky grid size-20 place-items-center rounded-full font-display text-[30px] font-semibold ring-4 ring-sheet md:size-24 md:text-[36px]">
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
          <div className="tile mt-5 flex flex-wrap items-end justify-between gap-x-8 gap-y-5 rounded-xl p-4 md:p-5">
            <div className="flex flex-wrap gap-2 text-[12.5px] text-muted">
              {session?.user.email && <Chip>{session.user.email}</Chip>}
              <Chip>Follow up after {profile.followUpDays} {profile.followUpDays === 1 ? "day" : "days"}</Chip>
              {profile.updatedAt && <Chip>Updated {timeAgo(profile.updatedAt)}</Chip>}
            </div>
            <div className="w-full sm:w-64">
              <div className="flex items-baseline justify-between text-[13px]">
                <span className="font-medium">Profile strength</span>
                <span className="tabular font-semibold">{score}%</span>
              </div>
              <div className="well mt-2 h-2 overflow-hidden rounded-full">
                <motion.div className={cx("gloss h-full origin-left rounded-full", score === 100 ? "gloss-mint" : "gloss-sky")} initial={{ scaleX: 0 }} animate={{ scaleX: score / 100 }} transition={{ duration: 0.7, ease: EASE_OUT }} />
              </div>
              <p className="mt-2 truncate text-[12.5px] text-muted">
                {score === 100 ? "All set for great drafts." : `Add: ${checks.filter((c) => !c.done).map((c) => c.label.toLowerCase()).join(", ")}`}
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-2 xl:grid-cols-3">
          <RolesCard profile={profile} roles={roles} />
          <Panel title="Resume" aside={<button className="font-medium text-brand hover:underline disabled:opacity-60" disabled={resume.busy} onClick={resume.pick}>{resume.busy ? "Reading…" : "Replace"}</button>}>
            {profile.resumeText ? (
              <>
                <div className="flex items-center gap-3">
                  <span aria-hidden className="gloss gloss-violet grid size-10 shrink-0 place-items-center rounded-xl text-[11px] font-semibold uppercase">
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
      <Memories />
    </div>
  );
}

const splitRoles = (s: string) => s.split(/[,\n]/).map((r) => r.trim()).filter(Boolean);

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="chip inline-flex h-8 items-center rounded-[10px] px-3.5 text-muted">{children}</span>;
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
    <Panel className="min-w-0 md:col-span-2 xl:col-span-1" title="Roles you want" description="Drafts are written for these roles.">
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
              className="chip inline-flex h-9 items-center gap-1 rounded-[10px] pl-3.5 pr-1 text-[13.5px] font-medium"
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
    <div className="tile mt-4 overflow-hidden rounded-xl">
      <button
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-[14px] transition-colors hover:bg-ink/[0.03]"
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
    validators: { onSubmit: profileFormInput },
    onSubmit: async ({ value }) => {
      await api("/api/profile", { method: "PUT", json: value });
      await qc.invalidateQueries({ queryKey: keys.profile });
      onDone(true);
    },
  });

  const text = (name: "headline" | "targetRoles" | "phone" | "city" | "currentRole" | "portfolioUrl" | "skills", label: string, placeholder: string) => (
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
      <Section title="For your emails" hint="AI uses only these facts. Filled in from your resume.">
        {text("phone", "Phone", "+91 98765 43210")}
        {text("city", "City", "Pune")}
        {text("currentRole", "Current job or internship", "SDE intern at Lumen Labs")}
        {text("portfolioUrl", "Portfolio link", "https://you.dev")}
        {text("skills", "Top skills", "React, Node.js, PostgreSQL")}
        <form.Field name="candidateType">
          {(f) => (
            <div>
              <Label htmlFor="ctype">You are</Label>
              <select id="ctype" className={inputCls} value={f.state.value} onChange={(e) => f.handleChange(e.target.value as CandidateType)}>
                <option value="">Not set</option>
                <option value="intern">A student or intern</option>
                <option value="fresher">A fresher</option>
                <option value="experienced">Experienced</option>
              </select>
            </div>
          )}
        </form.Field>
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
  const shown = all ? matching : matching.slice(0, 6);

  return (
    <Panel title="What AI remembers" description="Facts used in your emails. Remove anything wrong.">
      <form
        className="flex max-w-2xl gap-2"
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
        <Segmented label="Filter memories" role="tablist" options={options} value={filter} onChange={setFilter} className="well mt-4 w-fit max-w-full flex-wrap rounded-xl p-1" itemClassName="h-8 px-3 text-[13px]" />
      )}

      <ul className="mt-5 grid gap-3 md:grid-cols-2">
        {data?.length === 0 && <li className="md:col-span-2"><Empty>Nothing yet. Upload your resume to start.</Empty></li>}
        <AnimatePresence initial={false}>
          {shown.map((m) => (
            <motion.li
              key={m.id}
              layout="position"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="tile tile-hover flex items-start gap-3 rounded-xl p-4"
            >
              <div className="min-w-0 flex-1">
                <p className="text-[14px] leading-relaxed">{m.content}</p>
                <p className="mt-1.5 text-[12px] text-muted">{SOURCE[m.source]}, {timeAgo(m.createdAt)}</p>
              </div>
              <button
                className="chip -mr-1 -mt-1 grid size-8 shrink-0 place-items-center rounded-[10px] text-muted hover:text-ink"
                disabled={del.isPending}
                onClick={() => del.mutate(m.id)}
                aria-label={`Forget: ${m.content}`}
                title="Forget"
              >
                <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M7 7l10 10M17 7 7 17" /></svg>
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      {matching.length > 6 && (
        <button className="mt-4 w-full rounded-[10px] border border-line py-2.5 text-[13px] font-medium text-brand transition-colors hover:bg-brand-tint" onClick={() => setAll((a) => !a)}>
          {all ? "Show less" : `Show all ${matching.length}`}
        </button>
      )}
    </Panel>
  );
}

function Row({ on, title, hint, action }: { on: boolean; title: string; hint: string; action: React.ReactNode }) {
  return (
    <li className="tile flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl p-4">
      <span aria-hidden className={cx("grid size-6 shrink-0 place-items-center rounded-full text-[12px] font-bold", on ? "bg-good text-white" : "border border-line-strong bg-sheet")}>{on ? "✓" : ""}</span>
      <div className="min-w-0 flex-1 basis-[13rem]">
        <p className="text-[15px] font-semibold">{title}</p>
        <p className="mt-0.5 text-[13px] text-muted">{hint}</p>
      </div>
      <div className="shrink-0 pl-10 sm:pl-0">{action}</div>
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
    <Panel id="gmail" className="flex scroll-mt-24 flex-col" title="Gmail" description="Connect it to send emails from your own address.">
      {!g ? null : !g.googleConfigured ? (
        <Empty>Google sign-in isn&rsquo;t set up on this server yet.</Empty>
      ) : (
        <>
          <ul className="space-y-3">
            <Row
              on={g.canSend}
              title="Send emails you approve"
              hint="Only when you press Send."
              action={g.canSend ? <span className="text-[13px] font-semibold text-good">Connected</span> : <Button size="sm" onClick={() => link([SEND])}>Connect Gmail</Button>}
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
          <p className="mt-auto flex items-start gap-2 pt-6 text-[13px] text-muted">
            <svg viewBox="0 0 24 24" className="mt-0.5 size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
            </svg>
            We keep only sender, subject and preview. Never attachments or passwords.
          </p>
          {(g.canSend || g.canRead) &&
            (confirm ? (
              <div className="tile mt-4 rounded-xl p-4 text-[13px]">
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
