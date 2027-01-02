"use client";

import { BrandLoader } from "./brand-loader";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { useUser } from "@/lib/client/user";
import { api } from "@/lib/client/api";
import { buildClosing, extraSignature, SIGN_OFF } from "@/lib/email-closing";
import { EMAIL_TEMPLATES } from "@/lib/email-style";
import { INBOX_ACCESS } from "@/lib/gmail-scopes";
import { DisconnectDialog, GmailMark, useConnectGmail, useInboxSorting } from "./gmail";
import { VerifiedBadge } from "./verified-badge";
import { keys, useGmail, useMemories, useProfile, useWritingStyle, type CandidateType, type Profile, type ProfileFields } from "@/lib/client/queries";
import { confirmResume, ResumeNeedsConfirmation, uploadResume } from "@/lib/client/resume-upload";
import { timeAgo } from "./format";
import { profileFormInput } from "@/lib/validators";
import { EASE_OUT, Segmented } from "./motion";
import { WritingStyle } from "./writing-style";
import { Button, ButtonLink, Empty, FieldError, Label, PageHeader, Panel, cx, inputCls, textareaCls } from "./ui";


export function Settings() {
  const profile = useProfile();
  return profile.data ? <ProfileCard profile={profile.data} /> : <BrandLoader />;
}

const fieldsOf = (p: Profile): ProfileFields => ({
  name: p.name,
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

/** Where to go back to after the resume, when someone came here from an email they wanted to write. */
const COMPANY_PATH = /^\/app\/companies\/[0-9a-f-]{36}(\?|$)/;

function ProfileCard({ profile }: { profile: Profile }) {
  const next = useSearchParams().get("next");
  const back = next && COMPANY_PATH.test(next) ? next : null;
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const { inputRef, ...resume } = useResumeUpload((msg) => {
    setEditing(false);
    setNote(msg);
  });
  const mode = editing ? "edit" : isEmpty(profile) ? "empty" : "view";

  const ready = back !== null && mode === "view" && profile.resumeText.trim() !== "";

  return (
    <div>
      {ready && (
        <section className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-card bg-brand-tint px-5 py-4 md:px-6" role="status">
          <div>
            <p className="text-[15.5px] font-medium">Your resume is in</p>
            <p className="mt-0.5 text-[14px] text-ink-soft">This is what AI will use. Check it, then go back to your email.</p>
          </div>
          <ButtonLink href={back}>Write the email</ButtonLink>
        </section>
      )}
      <input ref={inputRef} type="file" accept=".pdf,.docx" className="sr-only" id="resume-file" onChange={(e) => e.target.files?.[0] && resume.read(e.target.files[0])} />
      <AnimatePresence>
        {((note && !ready) || resume.error) && (
          <motion.p
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className={cx("mb-4 inline-flex rounded-[10px] px-4 py-2 text-[13px] font-medium", resume.error ? "border border-line-strong bg-sheet" : "bg-brand-tint text-brand-soft")}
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

function useResumeUpload(onRead: (msg: string) => void) {
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
  const { email } = useUser();
  const memories = useMemories().data?.length ?? 0;
  const closing = useClosing(profile);
  const name = profile.name;
  const roles = splitRoles(profile.targetRoles);
  const checks = [
    { done: !!profile.headline, label: "Headline" },
    { done: roles.length > 0, label: "Roles you want" },
    { done: !!profile.resumeText, label: "Resume" },
    { done: !!profile.phone.trim(), label: "Phone number" },
    { done: memories >= 3, label: "3 facts AI remembers" },
  ];
  const actions = (
    <>
      <Button tone="outline" size="sm" disabled={resume.busy} onClick={resume.pick}>{resume.busy ? "Reading…" : "Upload resume"}</Button>
      <Button size="sm" onClick={onEdit}>Edit profile</Button>
    </>
  );
  const score = Math.round((checks.filter((c) => c.done).length / checks.length) * 100);

  return (
    <div className="space-y-5 max-sm:space-y-4">
      <section className="surface overflow-hidden rounded-card p-2">
        <div aria-hidden className="aurora h-24 rounded-xl max-sm:h-16 md:h-32" />
        <div className="px-4 pb-4 max-sm:px-2 max-sm:pb-2 md:px-5 md:pb-5">
          <div className="-mt-10 flex flex-wrap items-end justify-between gap-4 md:-mt-12">
            <span aria-hidden className="gloss gloss-sky grid size-20 max-sm:ml-1 place-items-center rounded-full font-display text-[30px] font-semibold ring-4 ring-sheet md:size-24 md:text-[36px]">
              {(name.trim()[0] ?? "?").toUpperCase()}
            </span>
            <div className="flex gap-2 max-sm:hidden">{actions}</div>
          </div>
          <h1 className="mt-4 max-sm:mt-3 font-display text-[26px] max-sm:text-[23px] font-semibold leading-tight tracking-[-0.03em]">{name || "You"}</h1>
          <p className={cx("mt-1 max-w-[60ch] text-[15px]", profile.headline ? "text-ink-soft" : "text-muted")}>
            {profile.headline || <button className="text-brand hover:underline" onClick={onEdit}>Add a headline</button>}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:hidden">{actions}</div>
          <div className="tile mt-5 max-sm:mt-4 flex flex-wrap items-end justify-between gap-x-8 gap-y-5 rounded-xl p-4 md:p-5">
            <div className="flex min-w-0 flex-wrap gap-2 text-[12.5px] text-muted max-sm:w-full max-sm:flex-col max-sm:flex-nowrap max-sm:gap-1 max-sm:text-[14px]">
              <Chip>{email}</Chip>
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
                {score === 100 ? "All set for great drafts." : `Add: ${checks.filter((c) => !c.done).map((c) => c.label.charAt(0).toLowerCase() + c.label.slice(1)).join(", ")}`}
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 max-sm:gap-4 md:grid-cols-2 xl:grid-cols-3">
          <RolesCard profile={profile} roles={roles} />
          <Panel title="Resume" aside={<button className="font-medium text-brand hover:underline disabled:opacity-60 max-lg:-m-2 max-lg:p-3 max-lg:text-[14px]" disabled={resume.busy} onClick={resume.pick}>{resume.busy ? "Reading…" : "Replace"}</button>}>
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
          <Panel title="How your emails end" aside={<button className="font-medium text-brand hover:underline max-lg:-m-2 max-lg:p-3 max-lg:text-[14px]" onClick={onEdit}>Edit</button>}>
            <p className="whitespace-pre-line border-l-2 border-brand/40 pl-4 text-[14px] leading-relaxed text-ink-soft [overflow-wrap:anywhere]">{closing}</p>
            {oneWord(name) && <p className="mt-3 text-[13px] text-muted">Only your first name is saved. <button className="font-medium text-brand hover:underline" onClick={onEdit}>Add your surname</button></p>}
          </Panel>
      </div>
      <WritingStyle />
      <Memories />
    </div>
  );
}

const oneWord = (name: string) => name.trim() !== "" && !/\s/.test(name.trim());

/** The end of every email, built the same way the server builds it. */
function useClosing({ name, phone, signature }: Pick<ProfileFields, "name" | "phone" | "signature">) {
  const style = useWritingStyle().data?.style;
  return buildClosing({ signOff: style?.signOff ?? "", defaultSignOff: EMAIL_TEMPLATES[style?.template ?? "simple"].signOff, signature, name, phone });
}

const splitRoles = (s: string) => s.split(/[,\n]/).map((r) => r.trim()).filter(Boolean);

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="chip inline-flex items-center text-muted sm:h-8 sm:rounded-[10px] sm:px-3.5 max-sm:!bg-transparent max-sm:!shadow-none max-sm:!text-muted max-sm:[overflow-wrap:anywhere]">{children}</span>;
}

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
              className="chip inline-flex h-9 max-lg:h-11 items-center gap-1 rounded-[10px] pl-3.5 pr-1 text-[13.5px] max-lg:text-[14px] font-medium"
            >
              {r}
              <button
                aria-label={`Remove ${r}`}
                disabled={save.isPending}
                onClick={() => save.mutate(roles.filter((x) => x !== r))}
                className="grid size-7 max-lg:size-10 place-items-center rounded-full text-muted transition-colors hover:bg-line hover:text-ink"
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
      <FieldError>{tooLong ? "That's too many roles. Remove one first." : null}</FieldError>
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

function ClosingPreview(fields: Pick<ProfileFields, "name" | "phone" | "signature">) {
  const closing = useClosing(fields);
  return (
    <div className="tile rounded-xl p-4">
      <p className="text-[13px] font-medium text-muted">How it looks</p>
      <p className="mt-2 whitespace-pre-line text-[14px] leading-relaxed [overflow-wrap:anywhere]">{closing}</p>
    </div>
  );
}

function ProfileForm({ initial, onDone }: { initial: ProfileFields; onDone: (saved: boolean) => void }) {
  const qc = useQueryClient();
  const router = useRouter();
  const firstLine = initial.signature.trim().split("\n")[0].trim();
  const signOff = SIGN_OFF.test(firstLine) ? `${firstLine}\n` : "";
  const form = useForm({
    // Name and phone have their own fields, so an older sign-off that repeats them is shown without them.
    defaultValues: { ...initial, signature: extraSignature(initial.signature, initial.name) },
    validators: { onSubmit: profileFormInput },
    onSubmit: async ({ value }) => {
      await api("/api/profile", { method: "PUT", json: { ...value, signature: `${signOff}${value.signature.trim()}`.trim() } });
      await qc.invalidateQueries({ queryKey: keys.profile });
      if (value.name.trim() !== initial.name) {
        await authClient.getSession({ query: { disableCookieCache: true } });
        router.refresh();
      }
      onDone(true);
    },
  });

  const text = (name: "name" | "headline" | "targetRoles" | "phone" | "city" | "currentRole" | "portfolioUrl" | "skills", label: string, placeholder: string) => (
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
        {text("name", "Full name", "Riya Sharma")}
        <form.Subscribe selector={(s) => s.values.name}>
          {(name) => (oneWord(name) ? <p className="!mt-1.5 text-[13px] text-muted">Add your surname too. Emails use your full name.</p> : null)}
        </form.Subscribe>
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
      <Section title="Emails" hint="How they end, and when to follow up.">
        <form.Field name="signature">
          {(f) => (
            <div>
              <Label htmlFor="sig">One more line, if you want</Label>
              <textarea id="sig" rows={2} className={textareaCls} placeholder="linkedin.com/in/you" value={f.state.value} onChange={(e) => f.handleChange(e.target.value)} />
              <p className="mt-1 text-[12.5px] text-muted">Your name and phone are added for you, once.</p>
            </div>
          )}
        </form.Field>
        <form.Subscribe selector={(s) => s.values}>
          {(v) => <ClosingPreview name={v.name} phone={v.phone} signature={`${signOff}${v.signature}`} />}
        </form.Subscribe>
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
    <Panel id="facts" className="scroll-mt-24" title="What AI remembers" description="Facts used in your emails. Remove anything wrong.">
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

export function GmailPanel() {
  const { data: g } = useGmail();
  const connect = useConnectGmail();
  const sorting = useInboxSorting();
  const [asking, setAsking] = useState(false);
  const error = connect.error ?? sorting.error;
  const connected = g?.canSend === true;

  return (
    <Panel id="gmail" className="scroll-mt-24" title="Gmail" description={g?.googleConfigured && !connected ? <VerifiedBadge /> : !connected ? "Send from your own address." : INBOX_ACCESS ? "Send from your own address and see company replies here." : "Send from your own address. Replies come to your Gmail."}>
      {!g ? null : !g.googleConfigured ? (
        <Empty>Google sign-in isn&rsquo;t set up on this server yet.</Empty>
      ) : (
        <div className="space-y-3">
          <div className="tile flex flex-wrap items-center gap-3 rounded-xl p-4">
            <GmailMark className="size-6 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-[14.5px] font-medium">{connected ? "Connected" : "Not connected"}</p>
              {connected && <p className="text-[13px] text-muted max-sm:hidden">Nothing is sent until you press Send.</p>}
            </div>
            {connected ? (
              <Button tone="outline" size="sm" onClick={() => setAsking(true)}>Disconnect</Button>
            ) : (
              <Button size="sm" disabled={connect.isPending} aria-label="Connect Gmail" onClick={() => connect.mutate(false)}>{connect.isPending ? "Opening…" : "Connect"}</Button>
            )}
          </div>
          {INBOX_ACCESS && connected && (
            <div className="tile flex items-center gap-3 rounded-xl p-4 max-sm:flex-col max-sm:items-stretch">
              <div className="min-w-0 flex-1">
                <p className="text-[14.5px] font-medium">Sort company replies</p>
                <p className="text-[13px] text-muted">Labels replies and job alerts. Never deletes mail.</p>
              </div>
              {g.canRead ? (
                <label className="flex items-center gap-2.5 text-[13px] font-medium">
                  <input type="checkbox" className="size-4 accent-[var(--color-brand)]" checked={g.inboxSyncEnabled} disabled={sorting.isPending} onChange={(e) => sorting.mutate(e.target.checked)} />
                  {g.inboxSyncEnabled ? "On" : "Off"}
                </label>
              ) : (
                <Button tone="outline" size="sm" disabled={connect.isPending} onClick={() => connect.mutate(true)}>Allow inbox access</Button>
              )}
            </div>
          )}
          {connected && <p className="px-1 pt-1 text-[13px] text-muted">{g.canRead ? "For sorting, we keep the sender, subject and preview. AI (OpenAI) reads the mail our rules can’t sort." : "Joblessly can only send. It can’t read your inbox."}</p>}
        </div>
      )}
      {error && <p className="mt-4 text-[13px] font-medium" role="alert">{error.message}</p>}
      {asking && <DisconnectDialog onClose={() => setAsking(false)} />}
    </Panel>
  );
}
