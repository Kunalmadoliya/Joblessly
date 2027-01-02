"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { PLANS } from "@/lib/billing/plans";
import { api } from "@/lib/client/api";
import { keys, useWritingStyle } from "@/lib/client/queries";
import { EMAIL_TEMPLATES, TEMPLATE_IDS, type EmailStyle, type TemplateId } from "@/lib/email-style";
import { emailStyleInput } from "@/lib/validators";
import { Button, ButtonLink, Empty, FieldError, Label, Panel, cx, inputCls, textareaCls } from "./ui";

type TextField = Exclude<keyof EmailStyle, "template" | "learnFromSent">;

export function WritingStyle() {
  const saved = useWritingStyle();
  const root = useRef<HTMLDivElement>(null);
  const ready = saved.data !== undefined;
  useEffect(() => {
    if (ready && location.hash === "#writing-style") root.current?.scrollIntoView({ block: "start" });
  }, [ready]);

  return (
    <div id="writing-style" ref={root} className="scroll-mt-24">
      <Panel title="Writing style" description="How AI writes your emails. You can skip everything here.">
        {saved.data ? <StyleForm {...saved.data} /> : <Empty>{saved.isError ? "Your writing style didn't load. Refresh the page." : "Loading…"}</Empty>}
      </Panel>
    </div>
  );
}

function StyleForm({ style: saved, allowed, ownEmails, notes }: { style: EmailStyle; allowed: TemplateId[]; ownEmails: number; notes: string[] }) {
  const qc = useQueryClient();
  const [style, setStyle] = useState(saved);
  const [viewing, setViewing] = useState<TemplateId>(saved.template);
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const save = useMutation({
    mutationFn: (json: EmailStyle) => api("/api/profile/style", { method: "PUT", json }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.style }),
  });

  const set = <K extends keyof EmailStyle>(key: K, value: EmailStyle[K]) => {
    save.reset();
    setStyle((s) => ({ ...s, [key]: value }));
  };
  const pick = (id: TemplateId) => {
    setViewing(id);
    if (allowed.includes(id)) set("template", id);
  };
  const submit = () => {
    const parsed = emailStyleInput.safeParse(style);
    setErrors(parsed.success ? {} : Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
    if (parsed.success) save.mutate(parsed.data);
  };

  const shown = EMAIL_TEMPLATES[viewing];
  const locked = !allowed.includes(viewing);

  const field = (name: TextField, label: string, placeholder: string, rows?: number) => (
    <div>
      <Label htmlFor={`style-${name}`}>{label}</Label>
      {rows ? (
        <textarea id={`style-${name}`} rows={rows} className={textareaCls} placeholder={placeholder} value={style[name]} onChange={(e) => set(name, e.target.value)} />
      ) : (
        <input id={`style-${name}`} className={inputCls} placeholder={placeholder} value={style[name]} onChange={(e) => set(name, e.target.value)} />
      )}
      <FieldError>{errors[name]}</FieldError>
    </div>
  );

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div role="group" aria-label="Email template" className="grid content-start gap-2 max-lg:grid-cols-2">
          {TEMPLATE_IDS.map((id) => {
            const t = EMAIL_TEMPLATES[id];
            const open = allowed.includes(id);
            return (
              <button
                key={id}
                type="button"
                aria-pressed={style.template === id}
                onClick={() => pick(id)}
                className={cx(
                  "min-w-0 rounded-xl border px-4 py-3 text-left transition-colors",
                  style.template === id ? "border-brand bg-brand-tint" : viewing === id ? "border-line-strong" : "border-line hover:border-line-strong",
                )}
              >
                <span className="flex flex-wrap items-center justify-between gap-x-2 text-[15px] font-medium">
                  {t.name}
                  {!open && <span className="text-[12.5px] text-muted">{PLANS[t.plan].name}</span>}
                </span>
                <span className="mt-0.5 block text-[13px] text-muted">{t.hint}</span>
              </button>
            );
          })}
        </div>
        <div className="tile rounded-xl p-5" aria-live="polite">
          <p className="text-[12.5px] text-muted">Example for a made-up person</p>
          <p className="mt-2 text-[15px] font-medium">{shown.sample.subject}</p>
          <p className="mt-3 whitespace-pre-line text-[14px] leading-relaxed text-ink-soft [overflow-wrap:anywhere]">{shown.sample.body}</p>
          {locked && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <p className="text-[14px]">{shown.name} comes with {PLANS[shown.plan].name} and up.</p>
              <ButtonLink size="sm" href="/app/billing">See plans</ButtonLink>
            </div>
          )}
        </div>
      </div>

      <div className="mt-7 grid grid-cols-[minmax(0,1fr)] gap-5 border-t border-line pt-6 md:grid-cols-2">
        {field("describe", "Describe your style", "Short sentences, friendly, simple English", 3)}
        {field("sample", "Paste an email you like", "AI copies how it sounds, not what it says", 3)}
        {field("greeting", "Greeting", EMAIL_TEMPLATES[style.template].greeting)}
        {field("signOff", "Sign-off", EMAIL_TEMPLATES[style.template].signOff)}
        {field("always", "Always mention", "I can join in 2 weeks")}
        {field("never", "Never mention", "Salary, notice period")}
      </div>

      <label className="tile mt-6 flex cursor-pointer items-start gap-3 rounded-xl p-4">
        <input type="checkbox" className="mt-1 size-4 shrink-0 accent-[var(--color-brand)]" checked={style.learnFromSent} onChange={(e) => set("learnFromSent", e.target.checked)} />
        <span className="min-w-0">
          <span className="block text-[15px] font-medium">Learn from emails I send</span>
          <span className="mt-0.5 block text-[13px] text-muted">
            AI reads your last 5 emails that you wrote or edited in Joblessly. It learns how you write, and never uses an old company&rsquo;s name.{" "}
            {ownEmails === 0 ? "None to learn from yet. Edit a draft before you send it." : `${ownEmails} ready to learn from.`}
          </span>
        </span>
      </label>

      {notes.length > 0 && (
        <div className="mt-5">
          <p className="text-[13px] font-medium">What AI learned</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[14px] text-ink-soft">
            {notes.map((n) => <li key={n}>{n}</li>)}
          </ul>
        </div>
      )}

      <div className="mt-6 flex items-center gap-3 border-t border-line pt-5">
        <Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save style"}</Button>
        {save.isSuccess && <span role="status" className="text-[13px] font-medium text-muted">Saved. Your next draft uses it.</span>}
      </div>
    </form>
  );
}
