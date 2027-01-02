"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client/api";
import { runAndWait } from "@/lib/client/runs";
import { keys, useMemories, useWritingStyle } from "@/lib/client/queries";
import { ADJUSTMENT, ADJUSTMENTS, MAX_FACTS, type Adjustment } from "@/lib/email-style";
import { Button, Label, TextLink, cx, inputCls } from "./ui";

export type DraftText = { subject: string; body: string };
export type DraftResult = DraftText & { id: string; needsProfile: boolean; usedFacts: string[]; missedFacts: string[] };
export type DraftFor = { companyId: string; toAddress: string; targetRole?: string; jobPosting?: string; attachResume?: boolean };

type Ask = { emailId?: string; instructions?: string; factIds?: string[]; adjust?: Adjustment; currentBody?: string };
export const askForDraft = (about: DraftFor, ask: Ask) =>
  runAndWait<DraftResult>(() => api<{ runId: string }>("/api/v1/outreach/drafts", { method: "POST", json: { ...about, ...ask } }));

const FACTS_SHOWN = 6;
const OWN_FACTS = 3;

/**
 * The facts to choose from. Without `used`, the ones a new email starts with: the newest facts the user wrote.
 * With it, the ones AI said in this email.
 */
export function useFactPicker(used: string[] | null) {
  const facts = (useMemories().data ?? []).filter((m) => m.source === "manual" || m.source === "resume");
  const [picked, setPicked] = useState<string[] | null>(null);
  const start = (used ? facts.filter((f) => used.includes(f.content)) : facts.filter((f) => f.source === "manual").slice(0, OWN_FACTS)).slice(0, MAX_FACTS).map((f) => f.id);
  const ids = picked ?? start;
  const rank = (f: (typeof facts)[number]) => (start.includes(f.id) ? 0 : f.source === "manual" ? 1 : 2);
  return {
    list: [...facts].sort((a, b) => rank(a) - rank(b)),
    ids,
    touched: picked !== null,
    toggle: (id: string) => setPicked(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]),
    set: setPicked,
  };
}

export function FactPicker({ facts, disabled }: { facts: ReturnType<typeof useFactPicker>; disabled?: boolean }) {
  const [all, setAll] = useState(false);
  const shown = all ? facts.list : facts.list.slice(0, FACTS_SHOWN);
  const full = facts.ids.length >= MAX_FACTS;
  return (
    <div role="group" aria-label="Facts in this email">
      <p className="text-[13px] font-medium">Facts in this email</p>
      <p className="mt-0.5 text-[13px] text-muted">
        {facts.list.length === 0 ? (
          <>Nothing saved yet. <TextLink href="/app/settings#facts">Add a fact about you</TextLink></>
        ) : full ? (
          `That's ${MAX_FACTS}, the most that fit in one email.`
        ) : (
          "What you tick here always goes in."
        )}
      </p>
      {shown.length > 0 && (
        <ul className="mt-2.5 flex flex-wrap gap-2">
          {shown.map((f) => {
            const on = facts.ids.includes(f.id);
            return (
              <li key={f.id} className="max-w-full">
                <button
                  type="button"
                  aria-pressed={on}
                  disabled={disabled || (!on && full)}
                  onClick={() => facts.toggle(f.id)}
                  title={f.content}
                  className={cx(
                    "flex min-h-9 max-w-full items-center gap-2 rounded-[10px] border px-3 py-1.5 text-left text-[13px] font-medium transition-colors disabled:opacity-55 max-lg:min-h-11",
                    on ? "border-brand/35 bg-brand-tint text-brand-soft" : "border-line bg-sheet text-ink hover:border-line-strong",
                  )}
                >
                  <svg viewBox="0 0 16 16" className="size-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={on ? "m3.5 8.5 3 3 6-7" : "M8 3.5v9M3.5 8h9"} /></svg>
                  <span className="line-clamp-2 min-w-0 [overflow-wrap:anywhere]">{f.content}</span>
                  {f.source === "manual" && <span className={cx("shrink-0 font-normal", on ? "opacity-75" : "text-muted")}>yours</span>}
                </button>
              </li>
            );
          })}
          {facts.list.length > FACTS_SHOWN && (
            <li>
              <button type="button" className="min-h-9 px-2 text-[13px] font-medium text-brand hover:underline max-lg:min-h-11" onClick={() => setAll((a) => !a)}>{all ? "Show fewer" : `Show all ${facts.list.length}`}</button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

type ToolsProps = {
  emailId: string;
  about: DraftFor;
  text: DraftText;
  usedFacts: string[];
  /** Saves what was typed, so nothing is lost if AI fails. */
  beforeRewrite: () => Promise<unknown>;
  onText: (next: DraftText & { usedFacts: string[] }, by: "ai" | "undo") => void;
  onBusy: (busy: boolean) => void;
  disabled?: boolean;
};

/** Everything AI can do to an email that already exists. The same box sits under a new email and a saved draft. */
export function DraftTools({ emailId, about, text, usedFacts, beforeRewrite, onText, onBusy, disabled }: ToolsProps) {
  const qc = useQueryClient();
  const facts = useFactPicker(usedFacts);
  const [change, setChange] = useState("");
  const [before, setBefore] = useState<(DraftText & { usedFacts: string[] })[]>([]);
  const [missed, setMissed] = useState<string[]>([]);
  const [adjusted, setAdjusted] = useState<Adjustment | null>(null);
  const writing = useWritingStyle().data;

  const rewrite = useMutation({
    mutationFn: async (adjust: Adjustment | null) => {
      onBusy(true);
      await beforeRewrite();
      return askForDraft(about, {
        emailId,
        currentBody: text.body,
        ...(adjust ? { adjust } : {}),
        ...(change.trim() ? { instructions: change.trim() } : {}),
        ...(facts.touched ? { factIds: facts.ids } : {}),
      });
    },
    onSuccess: (r, adjust) => {
      setBefore((b) => [...b, { ...text, usedFacts }]);
      setAdjusted(adjust);
      keep.reset();
      setChange("");
      setMissed(r.missedFacts);
      const again = facts.list.filter((f) => r.missedFacts.includes(f.content) || r.usedFacts.includes(f.content)).map((f) => f.id);
      facts.set(r.missedFacts.length ? again.slice(0, MAX_FACTS) : null);
      onText(r, "ai");
    },
    onSettled: () => {
      onBusy(false);
      qc.invalidateQueries({ queryKey: keys.usage });
    },
  });
  const keep = useMutation({
    mutationFn: (a: Adjustment) => api("/api/profile/style", { method: "PUT", json: { ...writing!.style, template: ADJUSTMENT[a].template } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.style }),
  });
  const template = adjusted && ADJUSTMENT[adjusted].template;
  const canKeep = template && writing && writing.allowed.includes(template) && writing.style.template !== template;

  const undo = () => {
    const last = before.at(-1);
    if (!last) return;
    setBefore((b) => b.slice(0, -1));
    setMissed([]);
    setAdjusted(null);
    facts.set(null);
    onText(last, "undo");
  };

  const busy = rewrite.isPending;
  const off = busy || disabled || text.body.trim() === "";
  return (
    <div className="tile space-y-4 rounded-xl p-4" aria-busy={busy}>
      <div>
        <Label htmlFor="change">Change it with AI</Label>
        <div className="flex gap-2 max-sm:flex-col">
          <input
            id="change"
            className={inputCls}
            maxLength={500}
            placeholder="Like “mention my hackathon”"
            value={change}
            onChange={(e) => setChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
              // Enter here asks AI. It must not send the email.
              e.preventDefault();
              if (!off) rewrite.mutate(null);
            }}
          />
          <Button type="button" className="h-11 shrink-0" disabled={off} onClick={() => rewrite.mutate(null)}>{busy && rewrite.variables === null ? "Rewriting…" : "Rewrite"}</Button>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {ADJUSTMENTS.map((a) => (
            <Button key={a} type="button" tone="outline" size="sm" disabled={off} onClick={() => rewrite.mutate(a)}>{busy && rewrite.variables === a ? "Rewriting…" : ADJUSTMENT[a].label}</Button>
          ))}
          <Button type="button" tone="outline" size="sm" disabled={busy || disabled || before.length === 0} onClick={undo}>Undo</Button>
          {keep.isSuccess ? (
            <span role="status" className="text-[13px] text-muted">Saved. New emails will sound like this.</span>
          ) : (
            canKeep && <button type="button" className="text-[13px] font-medium text-brand hover:underline max-lg:py-2" disabled={keep.isPending} onClick={() => keep.mutate(adjusted)}>Always write like this</button>
          )}
        </div>
      </div>
      <FactPicker facts={facts} disabled={busy || disabled} />
      <p role="status" className={cx("text-[13px]", missed.length ? "font-medium" : "text-muted")}>
        {missed.length
          ? `AI left this out: ${missed.join("; ")}. Press Rewrite to try again, or type it in yourself.`
          : facts.touched
            ? "Press Rewrite to put these changes in the email."
            : "3 rewrites of each email are free, then 1 draft credit each."}
      </p>
    </div>
  );
}

const SAVE_AFTER_MS = 1200;

/**
 * Saves an email while it is being typed. Saves go out one at a time, so an older one never lands on top of a newer one.
 * `write` gets the latest value, and anything unsaved is written when the editor closes.
 */
export function useAutosave<T>({ value, dirty, valid, paused, write }: { value: T; dirty: boolean; valid: boolean; paused: boolean; write: (value: T) => Promise<unknown> }) {
  const [state, setState] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const latest = useRef({ value, due: false, write });
  useEffect(() => {
    latest.current = { value, due: dirty && valid && !paused, write };
  });

  const flush = useRef(() => {
    queue.current = queue.current.then(async () => {
      const { value, due, write } = latest.current;
      if (!due) return;
      setState("saving");
      await write(value).then(() => setState("saved"), () => setState("failed"));
    });
    return queue.current;
  });

  const typed = JSON.stringify(value);
  useEffect(() => {
    if (!dirty || !valid || paused) return;
    const t = setTimeout(() => void flush.current(), SAVE_AFTER_MS);
    return () => clearTimeout(t);
  }, [typed, dirty, valid, paused]);
  useEffect(() => {
    const save = flush.current;
    return () => void save();
  }, []);

  return { state: dirty ? (state === "saving" || state === "failed" ? state : "idle") : state, flush: () => flush.current() };
}
