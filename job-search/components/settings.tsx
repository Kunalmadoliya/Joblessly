"use client";

import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { api } from "@/lib/client/api";
import { keys, useGmail, useProfile, type Profile } from "@/lib/client/queries";
import { profileInput } from "@/lib/validators";
import { ThemeToggle } from "./theme-toggle";
import { Button, Card, FieldError, Label, cx, inputCls, textareaCls } from "./ui";

const SEND = "https://www.googleapis.com/auth/gmail.send";
const MODIFY = "https://www.googleapis.com/auth/gmail.modify";

export function Settings() {
  const profile = useProfile();
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-6">
      <div className="lg:col-span-4">{profile.data ? <ProfileForm initial={profile.data} /> : <Card variant="soft" className="h-96" />}</div>
      <div className="flex flex-col gap-4 lg:col-span-2">
        <GmailPanel />
        <Card className="flex items-center justify-between gap-4 p-6">
          <div>
            <h2 className="text-[16px] font-semibold">Appearance</h2>
            <p className="mt-1 text-[14px] text-muted">Switch between light and dark.</p>
          </div>
          <ThemeToggle />
        </Card>
      </div>
    </div>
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

  return (
    <Card className="p-6 md:p-8">
      <h1 className="display text-[clamp(2.4rem,5vw,3.6rem)]">Your profile.</h1>
      <p className="mt-3 max-w-[60ch] text-[15px] text-muted">
        AI drafts use only what you write here. The more specific your resume, the better the first email.
      </p>
      <form
        className="mt-6 space-y-5"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void form.handleSubmit();
        }}
      >
        {text("headline", "Headline", "Backend developer, 2 years, Node.js and Postgres")}
        {text("targetRoles", "Roles you want", "Backend engineer, SDE 1, platform engineer")}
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
        <form.Field name="signature">
          {(f) => (
            <div>
              <Label htmlFor="sig">Email signature</Label>
              <textarea id="sig" rows={3} className={textareaCls} placeholder={"Aarav Shah\n+91 98xxx xxxxx\nlinkedin.com/in/aarav"} value={f.state.value} onChange={(e) => { setSaved(false); f.handleChange(e.target.value); }} />
            </div>
          )}
        </form.Field>
        <form.Field name="followUpDays">
          {(f) => (
            <div>
              <Label htmlFor="fud">Remind me to follow up after</Label>
              <div className="flex items-center gap-2">
                <input id="fud" type="number" min={1} max={30} className={cx(inputCls, "w-20")} value={f.state.value} onChange={(e) => { setSaved(false); f.handleChange(Number(e.target.value)); }} />
                <span className="text-[14px] text-muted">days without a reply</span>
              </div>
              <FieldError>{f.state.meta.errors[0]?.message}</FieldError>
            </div>
          )}
        </form.Field>
        <div className="flex items-center gap-3">
          <form.Subscribe selector={(s) => s.isSubmitting}>
            {(busy) => <Button type="submit" size="lg" disabled={busy}>{busy ? "Saving…" : "Save profile"}</Button>}
          </form.Subscribe>
          {saved && <span className="text-[14px] font-semibold" role="status">Profile saved</span>}
        </div>
      </form>
    </Card>
  );
}

function GmailPanel() {
  const { data: g } = useGmail();
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);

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

  return (
    <Card id="gmail" variant="soft" className="scroll-mt-24 p-6 md:p-8">
      <h2 className="display text-[36px]">Gmail.</h2>
      {!g ? null : !g.googleConfigured ? (
        <p className="mt-3 text-[14px] text-muted">
          Google sign-in isn&rsquo;t set up on this server. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to the environment.
        </p>
      ) : (
        <ol className="mt-4 space-y-5">
          <li>
            <h3 className="text-[16px] font-semibold">1. Send from your address</h3>
            <p className="mt-1 text-[13.5px] text-muted">Lets Joblessly send the emails you approve. It can&rsquo;t read your mail with this.</p>
            {g.canSend ? (
              <p className="mt-3 inline-flex h-8 items-center rounded-full bg-ink px-3.5 text-[13px] font-semibold text-sheet">Connected</p>
            ) : (
              <Button tone="outline" className="mt-3" onClick={() => link([SEND])}>Connect Gmail</Button>
            )}
          </li>
          <li>
            <h3 className="text-[16px] font-semibold">2. Sort replies</h3>
            <p className="mt-1 text-[13.5px] text-muted">
              Reads the last 2 days of mail every 10 minutes, labels company replies, and archives newsletters under
              “Joblessly/Sorted out”. Never deletes anything.
            </p>
            {!g.canRead ? (
              <Button tone="outline" className="mt-3" onClick={() => link([SEND, MODIFY])}>Allow inbox access</Button>
            ) : (
              <label className="mt-3 flex items-center gap-3 text-[14px] font-semibold text-ink">
                <input
                  type="checkbox"
                  className="size-4 accent-black"
                  checked={g.inboxSyncEnabled}
                  disabled={toggle.isPending}
                  onChange={(e) => toggle.mutate(e.target.checked)}
                />
                {g.inboxSyncEnabled ? "Inbox sorting is on" : "Turn on inbox sorting"}
              </label>
            )}
          </li>
        </ol>
      )}
      {error && <p className="mt-4 text-[13px] font-semibold" role="alert">{error}</p>}
    </Card>
  );
}
