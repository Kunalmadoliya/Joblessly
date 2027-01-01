"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDeferredValue, useState } from "react";
import { createPortal } from "react-dom";
import type { AdminPayment, AdminUser, DayPoint, Insights, Overview, UserDetail } from "@/server/modules/admin/admin.service";
import { PAID_PLANS, PLANS } from "@/lib/billing/plans";
import { api, type Jsonify } from "@/lib/client/api";
import { shortDate, timeAgo } from "./format";
import { BarList, Change, DailyBars, LineChart } from "./charts";
import { Segmented } from "./motion";
import { Badge, Button, Card, Label, cx, inputCls } from "./ui";

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const EXTRA_LABEL = { site: "Searches", email: "Emails", draft: "AI drafts", resume_scan: "Resume scans" } as const;

export function AdminPanel() {
  const overview = useQuery({ queryKey: ["admin", "overview"], queryFn: () => api<Overview>("/api/admin/overview"), refetchInterval: 30_000 });
  const o = overview.data;

  const stats = o
    ? [
        { v: o.users.toLocaleString("en-IN"), l: "Users", s: `+${o.usersToday} today` },
        { v: inr(o.revenueRupees), l: "Revenue", s: `${o.student} Student, ${o.pro} Pro, ${o.power} Power` },
        { v: o.sentToday.toLocaleString("en-IN"), l: "Emails sent today", s: `${o.sentAll.toLocaleString("en-IN")} all time` },
        { v: o.searchesToday.toLocaleString("en-IN"), l: "Searches today", s: `${o.failedToday} not found` },
      ]
    : [];

  return (
    <div className="space-y-3">
      <h1 className="display text-[clamp(2rem,4vw,2.75rem)]">Overview</h1>
      {overview.error && <p className="font-semibold">{overview.error.message}</p>}

      <div className="stagger grid grid-cols-[minmax(0,1fr)] gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {(o ? stats : Array.from({ length: 4 }, () => null)).map((s, i) => (
          <Card key={i} variant={i === 0 ? "inverse" : "soft"} className="min-h-40 p-6 md:p-7">
            {s && (
              <>
                <p className={cx("text-[14px] font-semibold", i === 0 ? "text-veil" : "text-muted")}>{s.l}</p>
                <p className="display tabular mt-3 text-[52px]">{s.v}</p>
                <p className={cx("mt-1 text-[13px]", i === 0 ? "text-veil" : "text-muted")}>{s.s}</p>
              </>
            )}
          </Card>
        ))}
      </div>

      <InsightCharts />

      {o && (
        <Card className="p-6 md:p-7">
          <h2 className="text-[15px] font-semibold text-muted">Queues</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-[14px]">
              <thead className="text-[13px] text-muted">
                <tr className="border-b border-line">
                  {["Queue", "Waiting", "Running", "Scheduled", "Failed"].map((h) => (
                    <th key={h} className="py-2 pr-4 font-semibold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="tabular divide-y divide-line">
                {o.queues.map((q) => (
                  <tr key={q.name}>
                    <td className="py-2.5 pr-4 font-semibold">{q.name}</td>
                    <td className="pr-4">{q.waiting ?? 0}</td>
                    <td className="pr-4">{q.active ?? 0}</td>
                    <td className="pr-4">{q.delayed ?? 0}</td>
                    <td className={cx("pr-4", (q.failed ?? 0) > 0 && "font-semibold underline")}>{q.failed ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Users />
      <Payments />
    </div>
  );
}

const pick = (series: DayPoint[], k: keyof Omit<DayPoint, "day">) => series.map((d) => ({ day: d.day, value: d[k] }));

const RANGES = [{ value: "7", label: "7 days" }, { value: "30", label: "30 days" }, { value: "90", label: "90 days" }] as const;
const people = (n: number) => (n === 1 ? "person" : "people");

function InsightCharts() {
  const [days, setDays] = useState<"7" | "30" | "90">("30");
  const { data: d, error, isPlaceholderData } = useQuery({
    queryKey: ["admin", "insights", days],
    queryFn: () => api<Insights>(`/api/admin/insights?days=${days}`),
    refetchInterval: 60_000,
    placeholderData: keepPreviousData,
  });
  const ranked = (rows: Insights["features"], unit?: string) => rows.map((r) => ({ label: r.label, value: r.people, note: unit && r.times ? `${r.times.toLocaleString("en-IN")} ${unit}` : undefined }));
  const joined = d?.funnel[0].people ?? 0;

  return (
    <section aria-labelledby="insights" className="!mt-10 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2">
        <h2 id="insights" className="text-[22px] font-semibold tracking-[-0.015em]">How people use Joblessly</h2>
        <Segmented options={RANGES} value={days} onChange={setDays} label="Time range" className="well flex rounded-xl p-1" itemClassName="h-9 px-4 text-[14px] font-medium" />
      </div>
      {error && !d && <p className="text-[14px] text-muted" role="alert">{error.message}</p>}
      {!d && !error && <Card variant="soft" className="h-96" />}
      {d && (
        <div className={cx("grid grid-cols-[minmax(0,1fr)] gap-5 transition-opacity lg:grid-cols-3", isPlaceholderData && "opacity-60")}>
          <Card className="p-6 md:p-7 lg:col-span-3">
            <LineChart
              tall
              title="Activity"
              points={d.points}
              lines={[
                { key: "searches", label: "Company searches", total: d.now.searches },
                { key: "drafts", label: "AI email drafts", total: d.now.drafts },
                { key: "emails", label: "Emails sent", total: d.now.emails },
              ]}
            />
          </Card>
          <Card className="p-6 md:p-7">
            <LineChart title="New people" note={<Change now={d.now.signups} before={d.before.signups} days={d.days} />} points={d.points} lines={[{ key: "signups", label: "joined", total: d.now.signups }]} />
          </Card>
          <Card className="p-6 md:p-7">
            <LineChart title="Active people" note={<Change now={d.now.active} before={d.before.active} days={d.days} />} points={d.points} lines={[{ key: "active", label: "active", total: d.now.active }]} />
          </Card>
          <Card className="p-6 md:p-7">
            <LineChart title="Revenue" note={<Change now={d.now.revenue} before={d.before.revenue} days={d.days} format={inr} />} points={d.points} lines={[{ key: "revenue", label: "paid", total: d.now.revenue }]} format={inr} />
          </Card>
          <Card className="p-6 md:p-7">
            <BarList
              title="How far new people get"
              hint={`${joined.toLocaleString("en-IN")} ${people(joined)} joined in the last ${d.days} days`}
              of={joined}
              rows={d.funnel.map((s) => ({ label: s.label, value: s.people, note: `${joined ? Math.round((s.people / joined) * 100) : 0}%` }))}
              empty="Nobody joined in this period."
            />
          </Card>
          <Card className="p-6 md:p-7">
            <BarList title="What people use" hint="People who used each part" rows={ranked(d.features, "times")} empty="No activity in this period." />
          </Card>
          <Card className="p-6 md:p-7">
            <BarList title="Plans" hint="Everyone, today" rows={ranked(d.plans)} empty="No people yet." />
          </Card>
          <Card className="p-6 md:p-7 lg:col-span-2">
            <BarList title="Most searched companies" hint="People who searched each one" rows={ranked(d.companies, "searches")} empty="No searches in this period." />
          </Card>
          <Card className="p-6 md:p-7">
            <BarList title="Jobs people want" hint="From the profiles of active people" rows={ranked(d.roles)} empty="No roles added yet." />
          </Card>
        </div>
      )}
    </section>
  );
}

function Users() {
  const [q, setQ] = useState("");
  const query = useDeferredValue(q);
  const [open, setOpen] = useState<string | null>(null);
  const users = useQuery({ queryKey: ["admin", "users", query], queryFn: () => api<AdminUser[]>(`/api/admin/users?q=${encodeURIComponent(query)}`) });

  return (
    <Card className="p-6 md:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[17px] font-semibold">Users</h2>
        <label className="sr-only" htmlFor="user-q">Search users</label>
        <input id="user-q" className={cx(inputCls, "max-w-xs rounded-full")} placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-[14px]">
          <thead className="text-[13px] text-muted">
            <tr className="border-b border-line">
              {["User", "Status", "Plan", "Searches, 30d", "AI, 30d", "Emails sent", "Last active", ""].map((h) => (
                <th key={h} className="py-2 pr-4 font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {users.data?.length === 0 && (
              <tr><td colSpan={8} className="py-6 text-muted">No users match.</td></tr>
            )}
            {users.data?.map((u) => (
              <tr key={u.id}>
                <td className="py-3 pr-4">
                  <span className="block font-semibold">{u.name}</span>
                  <span className="text-[13px] text-muted">{u.email}</span>
                </td>
                <td className="pr-4">{u.banned ? <Badge variant="strike">Blocked</Badge> : <span className="text-muted">Active</span>}</td>
                <td className="pr-4 capitalize">{u.plan ?? "free"}{u.plan !== "free" && u.plan !== "lifetime" && u.periodEnd && <span className="block text-[12px] normal-case text-muted">until {shortDate(u.periodEnd)}</span>}</td>
                <td className="tabular pr-4">{u.searches30}</td>
                <td className="tabular pr-4">{u.ai30}</td>
                <td className="tabular pr-4">{u.sent}</td>
                <td className="pr-4 text-muted">{u.lastActive ? timeAgo(u.lastActive) : "Never"}</td>
                <td className="pr-4 text-right">
                  <Button tone="outline" className="h-8 text-[13px]" onClick={() => setOpen(u.id)}>Manage</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {open && <UserPanel id={open} onClose={() => setOpen(null)} />}
    </Card>
  );
}

function UserPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const qc = useQueryClient();
  const detail = useQuery({ queryKey: ["admin", "user", id], queryFn: () => api<UserDetail>(`/api/admin/users/${id}`) });
  const act = useMutation({
    meta: { inline: true },
    mutationFn: (body: Record<string, unknown>) => api(`/api/admin/users/${id}`, { method: "PATCH", json: body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin"] }),
  });
  const d = detail.data;

  return createPortal(
    <dialog
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      className="m-0 ml-auto h-dvh max-h-none w-full max-w-2xl overflow-y-auto bg-sheet p-0 text-ink backdrop:bg-black/40"
    >
      <div className="p-6 md:p-8">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="truncate text-[20px] font-semibold">{d?.user.name ?? "Loading…"}</h2>
            <p className="truncate text-[14px] text-muted">{d?.user.email}</p>
            {d && <p className="mt-1 text-[13px] text-muted">Joined {shortDate(d.user.createdAt)}. Last active {d.totals.lastActive ? timeAgo(d.totals.lastActive) : "never"}.</p>}
          </div>
          <form method="dialog"><Button tone="ghost" className="h-9">Close</Button></form>
        </div>
        {act.error && <p className="mt-3 text-[14px] font-semibold" role="alert">{act.error.message}</p>}
        {d && <UserBody key={JSON.stringify(d.extras) + d.plan + d.user.banned} d={d} busy={act.isPending} act={(b) => act.mutate(b)} />}
      </div>
    </dialog>,
    document.body,
  );
}

function UserBody({ d, busy, act }: { d: Jsonify<UserDetail>; busy: boolean; act: (b: Record<string, unknown>) => void }) {
  const [extras, setExtras] = useState(d.extras);
  const [days, setDays] = useState(30);
  const [reason, setReason] = useState("");
  const m = d.credits.meters;
  return (
    <div className="mt-6 space-y-6">
      {d.user.banned && (
        <p className="rounded-[14px] border border-brand p-4 text-[14px]">
          <span className="font-semibold">Blocked.</span> {d.user.banReason ?? "No reason given."}
        </p>
      )}
      <dl className="grid grid-cols-3 gap-3 sm:grid-cols-5">
        {[["Companies", d.totals.companies], ["Searches", d.totals.searches], ["Emails sent", d.totals.sent], ["AI drafts and scans", d.totals.ai], ["Memories", d.totals.memories]].map(([l, v]) => (
          <div key={l as string} className="rounded-[14px] bg-paper p-3">
            <dt className="text-[12px] text-muted">{l}</dt>
            <dd className="display tabular text-[26px]">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 sm:grid-cols-3">
        <DailyBars title="Searches" data={pick(d.series, "searches")} />
        <DailyBars title="Emails" data={pick(d.series, "emails")} />
        <DailyBars title="AI drafts and scans" data={pick(d.series, "ai")} />
      </div>

      <section className="border-t border-line pt-6">
        <h3 className="text-[17px] font-semibold">Credits left now</h3>
        <p className="tabular mt-1 text-[14px] text-muted">
          {m.site.limit - m.site.used} of {m.site.limit} searches, {m.email.limit - m.email.used} of {m.email.limit} emails, {m.draft.limit - m.draft.used} of {m.draft.limit} drafts, {m.resume_scan.limit - m.resume_scan.used} of {m.resume_scan.limit} resume scans. {d.credits.resetsAt ? `${d.credits.window === "pass" ? "Pass ends" : "Refills"} ${shortDate(d.credits.resetsAt)}.` : "Free credits don’t refill."} Emails are a daily cap.
        </p>
        <p className="mt-4 text-[14px] font-semibold">Extra credits on top of the plan</p>
        <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(["site", "email", "draft", "resume_scan"] as const).map((k) => (
            <div key={k}>
              <Label htmlFor={`x-${k}`}>{EXTRA_LABEL[k]}</Label>
              <input id={`x-${k}`} type="number" min={0} className={inputCls} value={extras[k]} onChange={(e) => setExtras({ ...extras, [k]: Math.max(0, Number(e.target.value) || 0) })} />
            </div>
          ))}
        </div>
        <Button className="mt-3" disabled={busy} onClick={() => act({ action: "credits", ...extras })}>Save extra credits</Button>
      </section>

      <section className="border-t border-line pt-6">
        <h3 className="text-[17px] font-semibold">Plan</h3>
        <p className="mt-1 text-[14px] text-muted">Now: <span className="font-semibold capitalize text-ink">{d.plan}</span>{d.periodEnd ? ` until ${shortDate(d.periodEnd)}` : d.plan === "power" ? " for good (old Lifetime)" : ""}</p>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <div>
            <Label htmlFor="pdays">Pass length, days</Label>
            <input id="pdays" type="number" min={1} max={3650} className={cx(inputCls, "!w-28")} value={days} onChange={(e) => setDays(Math.max(1, Number(e.target.value) || 1))} />
          </div>
          {PAID_PLANS.map((p) => (
            <Button key={p} tone="outline" disabled={busy} onClick={() => act({ action: "plan", plan: p, days })}>Give {PLANS[p].name}</Button>
          ))}
          <Button tone="ghost" disabled={busy} onClick={() => act({ action: "plan", plan: "free" })}>Set to Free</Button>
        </div>
      </section>

      <section className="border-t border-line pt-6">
        <h3 className="text-[17px] font-semibold">{d.user.banned ? "Unblock" : "Block this user"}</h3>
        {d.user.banned ? (
          <Button className="mt-3" disabled={busy} onClick={() => act({ action: "unblock" })}>Unblock and let them sign in</Button>
        ) : (
          <>
            <p className="mt-1 text-[14px] text-muted">Signs them out everywhere and stops them signing in. Their data stays.</p>
            <Label htmlFor="ban-reason" >Reason, shown only here</Label>
            <input id="ban-reason" className={inputCls} placeholder="Spamming companies" value={reason} onChange={(e) => setReason(e.target.value)} />
            <Button className="mt-1 !bg-ink !text-sheet" disabled={busy} onClick={() => act({ action: "block", reason: reason || undefined })}>Block user</Button>
          </>
        )}
      </section>
    </div>
  );
}

function Payments() {
  const payments = useQuery({ queryKey: ["admin", "payments"], queryFn: () => api<AdminPayment[]>("/api/admin/payments") });
  return (
    <Card className="p-6 md:p-7">
      <h2 className="text-[17px] font-semibold">Payments</h2>
      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-[14px]">
          <thead className="text-[13px] text-muted">
            <tr className="border-b border-line">
              {["User", "Plan", "Amount", "Status", "When", "Order"].map((h) => (
                <th key={h} className="py-2 pr-4 font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {payments.data?.length === 0 && (
              <tr><td colSpan={6} className="py-6 text-muted">No payments yet.</td></tr>
            )}
            {payments.data?.map((p) => (
              <tr key={p.id}>
                <td className="py-3 pr-4">{p.email}</td>
                <td className="pr-4 capitalize">{p.plan}</td>
                <td className="tabular pr-4 font-semibold">{inr(p.amountPaise / 100)}</td>
                <td className="pr-4"><Badge variant={p.status === "paid" ? "solid" : p.status === "failed" ? "strike" : "dashed"}>{p.status}</Badge></td>
                <td className="pr-4 text-muted">{timeAgo(p.createdAt)}</td>
                <td className="pr-4 text-[12px] text-muted">{p.orderId}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
