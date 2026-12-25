"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, type Jsonify } from "@/lib/client/api";
import type { getAutopilot, listJobs } from "@/server/modules/autopilot/autopilot.service";
import { Button, Empty, Label, Panel, TextLink, cx, inputCls, textareaCls } from "./ui";

type Autopilot = Awaited<ReturnType<typeof getAutopilot>>;
type Settings = Autopilot["settings"];
type JobItem = Jsonify<Awaited<ReturnType<typeof listJobs>>[number]>;

const PORTALS = [
  { id: "linkedin", name: "LinkedIn" },
  { id: "naukri", name: "Naukri" },
  { id: "indeed", name: "Indeed" },
  { id: "foundit", name: "Foundit" },
  { id: "internshala", name: "Internshala" },
] as const;

const autopilotKey = ["autopilot"] as const;
const useAutopilot = () => useQuery({ queryKey: [...autopilotKey, "settings"], queryFn: () => api<Autopilot>("/api/v1/autopilot") });
const useReviewQueue = (enabled: boolean) =>
  useQuery({ queryKey: [...autopilotKey, "review"], enabled, queryFn: () => api<{ items: JobItem[] }>("/api/v1/autopilot/jobs?view=review") });

export function AutopilotPanel() {
  const { data } = useAutopilot();
  if (!data?.available) return null;
  const locked = data.jobsPerMonth === 0;
  return (
    <Panel
      id="autopilot"
      className="scroll-mt-24"
      title="Job Alert Autopilot"
      description="Reads job alerts from the portals you pick, finds the company's HR email and drafts an email. Nothing is sent until you say “Mail it”."
      aside={
        locked ? null : (
          <span className="text-muted">
            {data.usedThisMonth}
            {data.jobsPerMonth === null ? "" : ` of ${data.jobsPerMonth}`} jobs in the last 30 days
          </span>
        )
      }
    >
      {locked ? (
        <Empty>
          Autopilot is in the Pro (25 jobs a month) and Power (60) plans. <TextLink href="/app/billing">See plans</TextLink>
        </Empty>
      ) : (
        <div className="grid gap-8 lg:grid-cols-2">
          <SettingsForm initial={data.settings} />
          <ReviewQueue enabled={data.settings.enabled} />
        </div>
      )}
    </Panel>
  );
}

const lpa = (inr: number | null) => (inr == null ? "" : String(inr / 100_000));

function SettingsForm({ initial }: { initial: Settings }) {
  const qc = useQueryClient();
  const [s, setS] = useState(initial);
  const [floor, setFloor] = useState(lpa(initial.salaryFloor));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const save = useMutation({
    mutationFn: (next: Settings) => api<Autopilot>("/api/v1/autopilot", { method: "PUT", json: { ...next, mode: undefined } }),
    onSuccess: (res) => {
      setError(null);
      setSaved(true);
      setS(res.settings);
      qc.setQueryData([...autopilotKey, "settings"], res);
      qc.invalidateQueries({ queryKey: [...autopilotKey, "review"] });
    },
    onError: (e) => setError(e.message),
  });
  const scan = useMutation({ mutationFn: () => api("/api/inbox/sync", { method: "POST" }) });
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => {
    setSaved(false);
    setS((p) => ({ ...p, [k]: v }));
  };
  const num = (v: string) => (v.trim() === "" ? null : Math.max(0, Math.round(Number(v))));
  const submit = (enabled = s.enabled) => {
    const f = floor.trim() === "" ? null : Math.round(Number(floor) * 100_000);
    save.mutate({ ...s, enabled, salaryFloor: Number.isFinite(f) ? f : null });
  };

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label className="flex items-center gap-3 text-[15px] font-semibold">
        <input type="checkbox" className="size-4 accent-[var(--color-brand)]" checked={s.enabled} disabled={save.isPending} onChange={(e) => submit(e.target.checked)} />
        {s.enabled ? "Autopilot is on" : "Turn on Autopilot"}
      </label>

      <fieldset>
        <legend className="mb-2 text-[13px] font-medium">Read alerts from</legend>
        <div className="flex flex-wrap gap-2">
          {PORTALS.map((p) => {
            const on = s.portals.includes(p.id);
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={on}
                onClick={() => set("portals", on ? s.portals.filter((x) => x !== p.id) : [...s.portals, p.id])}
                className={cx("rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition-colors", on ? "border-brand bg-brand text-white" : "border-line hover:border-line-strong")}
              >
                {p.name}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[12px] text-muted">Only mail from these portals&rsquo; own addresses is read. We never open job links or apply for you.</p>
      </fieldset>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label htmlFor="ap-exp">Your experience (years)</Label>
          <input id="ap-exp" className={inputCls} inputMode="numeric" value={s.experienceYears ?? ""} placeholder="From your profile" onChange={(e) => set("experienceYears", num(e.target.value))} />
        </div>
        <div>
          <Label htmlFor="ap-floor">Lowest pay (LPA)</Label>
          <input id="ap-floor" className={inputCls} inputMode="decimal" value={floor} placeholder="Any" onChange={(e) => { setSaved(false); setFloor(e.target.value); }} />
        </div>
        <div className="col-span-2">
          <Label htmlFor="ap-loc">Where you&rsquo;d work</Label>
          <input id="ap-loc" className={inputCls} value={s.locations} placeholder="Pune, Bengaluru, Remote (empty: your city)" onChange={(e) => set("locations", e.target.value)} />
        </div>
        <div>
          <Label htmlFor="ap-score">Lowest match score</Label>
          <input id="ap-score" className={inputCls} inputMode="numeric" value={s.minScore} onChange={(e) => set("minScore", Math.min(100, num(e.target.value) ?? 0))} />
        </div>
        <div>
          <Label htmlFor="ap-cap">Jobs a day, at most</Label>
          <input id="ap-cap" className={inputCls} inputMode="numeric" value={s.dailyCap} onChange={(e) => set("dailyCap", Math.min(30, Math.max(1, num(e.target.value) ?? 1)))} />
        </div>
        <div>
          <Label htmlFor="ap-qs">Quiet from (hour, IST)</Label>
          <input id="ap-qs" className={inputCls} inputMode="numeric" value={s.quietStart} onChange={(e) => set("quietStart", Math.min(23, num(e.target.value) ?? 0))} />
        </div>
        <div>
          <Label htmlFor="ap-qe">Quiet until (hour, IST)</Label>
          <input id="ap-qe" className={inputCls} inputMode="numeric" value={s.quietEnd} onChange={(e) => set("quietEnd", Math.min(23, num(e.target.value) ?? 0))} />
        </div>
      </div>
      <p className="text-[12px] text-muted">Each job uses 1 company search and 1 AI draft. Approved emails go out paced, with an opt-out line, outside your quiet hours.</p>
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save"}</Button>
        {saved && <span className="text-[13px] font-semibold text-good">Saved</span>}
        {initial.enabled && (
          <Button type="button" tone="outline" size="sm" disabled={scan.isPending || scan.isSuccess} onClick={() => scan.mutate()}>
            {scan.isSuccess ? "Scanning your inbox…" : "Scan my inbox now"}
          </Button>
        )}
      </div>
      {scan.error && <p className="text-[13px] font-semibold" role="alert">{scan.error.message}</p>}
      {error && <p className="text-[13px] font-semibold" role="alert">{error}</p>}
    </form>
  );
}

function ReviewQueue({ enabled }: { enabled: boolean }) {
  const { data } = useReviewQueue(true);
  const items = data?.items ?? [];
  return (
    <div>
      <h3 className="text-[15px] font-semibold">Mail it?</h3>
      <p className="mt-0.5 text-[13px] text-muted">Drafted emails for jobs from your alerts. Edit, then send or skip.</p>
      <ul className="mt-4 space-y-3">
        {items.length === 0 && <Empty>{enabled ? "No emails waiting. New job alerts show up here once they're drafted." : "Turn on Autopilot to start."}</Empty>}
        {items.map((j) => (
          <ReviewItem key={j.id} job={j} />
        ))}
      </ul>
    </div>
  );
}

function salaryText(j: JobItem) {
  if (j.salaryMin == null) return "";
  const per = j.salaryPeriod === "month" ? "/month" : " a year";
  const f = (n: number) => `₹${n.toLocaleString("en-IN")}`;
  return j.salaryMax && j.salaryMax !== j.salaryMin ? `${f(j.salaryMin)} to ${f(j.salaryMax)}${per}` : `${f(j.salaryMin)}${per}`;
}

function ReviewItem({ job }: { job: JobItem }) {
  const qc = useQueryClient();
  const [subject, setSubject] = useState(job.subject ?? "");
  const [body, setBody] = useState(job.body ?? "");
  const [error, setError] = useState<string | null>(null);
  const done = () => {
    qc.invalidateQueries({ queryKey: autopilotKey });
    qc.invalidateQueries({ queryKey: ["usage"] });
  };
  const approve = useMutation({
    mutationFn: () => api(`/api/v1/autopilot/jobs/${job.id}/approve`, { method: "POST", json: { toAddress: job.toAddress, subject, body, attachResume: true } }),
    onSuccess: done,
    onError: (e) => setError(e.message),
  });
  const skip = useMutation({
    mutationFn: () => api(`/api/v1/autopilot/jobs/${job.id}/skip`, { method: "POST" }),
    onSuccess: done,
    onError: (e) => setError(e.message),
  });
  const meta = [job.location, salaryText(job), `match ${job.matchScore}`].filter(Boolean).join(" · ");

  return (
    <li className="tile rounded-xl p-4">
      <p className="text-[15px] font-semibold">
        {job.role} <span className="font-normal text-muted">at</span> {job.companyName}
      </p>
      <p className="mt-0.5 text-[12px] text-muted">{meta}</p>
      <p className="mt-3 text-[13px]">
        <span className="text-muted">To</span> {job.toAddress}
      </p>
      <label className="sr-only" htmlFor={`s-${job.id}`}>Subject</label>
      <input id={`s-${job.id}`} className={cx(inputCls, "mt-2")} value={subject} onChange={(e) => setSubject(e.target.value)} />
      <label className="sr-only" htmlFor={`b-${job.id}`}>Email</label>
      <textarea id={`b-${job.id}`} className={cx(textareaCls, "mt-2 min-h-44 text-[14px]")} value={body} onChange={(e) => setBody(e.target.value)} />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={approve.isPending || skip.isPending} onClick={() => approve.mutate()}>{approve.isPending ? "Sending…" : "Mail it"}</Button>
        <Button size="sm" tone="ghost" disabled={approve.isPending || skip.isPending} onClick={() => skip.mutate()}>Skip</Button>
        {job.jobUrl && (
          <a href={job.jobUrl} target="_blank" rel="noopener noreferrer nofollow" className="ml-auto text-[13px] font-semibold text-muted underline underline-offset-4 hover:text-ink">
            See the job
          </a>
        )}
      </div>
      {error && <p className="mt-2 text-[13px] font-semibold" role="alert">{error}</p>}
    </li>
  );
}
