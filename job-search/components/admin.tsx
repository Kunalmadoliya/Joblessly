"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDeferredValue, useState } from "react";
import type { AdminPayment, AdminUser, Overview } from "@/lib/admin";
import { api } from "@/lib/client/api";
import { shortDate, timeAgo } from "./format";
import { Badge, Card, cx, inputCls } from "./ui";

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export function AdminPanel() {
  const overview = useQuery({ queryKey: ["admin", "overview"], queryFn: () => api<Overview>("/api/admin/overview"), refetchInterval: 30_000 });
  const o = overview.data;

  const stats = o
    ? [
        { v: o.users.toLocaleString("en-IN"), l: "Users", s: `+${o.usersToday} today` },
        { v: inr(o.revenueRupees), l: "Revenue", s: `${o.pro} Pro, ${o.lifetime} Lifetime` },
        { v: o.sentToday.toLocaleString("en-IN"), l: "Emails sent today", s: `${o.sentAll.toLocaleString("en-IN")} all time` },
        { v: o.searchesToday.toLocaleString("en-IN"), l: "Searches today", s: `${o.failedToday} not found` },
      ]
    : [];

  return (
    <div className="space-y-3">
      <h1 className="display text-[clamp(2.6rem,6vw,4.5rem)]">Overview.</h1>
      {overview.error && <p className="font-semibold">{overview.error.message}</p>}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(o ? stats : Array.from({ length: 4 }, () => null)).map((s, i) => (
          <Card key={i} variant={i === 0 ? "inverse" : "soft"} className="min-h-40 p-6">
            {s && (
              <>
                <p className={cx("text-[14px] font-semibold", i === 0 ? "text-[#a3a3a3]" : "text-muted")}>{s.l}</p>
                <p className="display tabular mt-3 text-[52px]">{s.v}</p>
                <p className={cx("mt-1 text-[13px]", i === 0 ? "text-[#a3a3a3]" : "text-muted")}>{s.s}</p>
              </>
            )}
          </Card>
        ))}
      </div>

      {o && (
        <Card className="p-6">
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

function Users() {
  const [q, setQ] = useState("");
  const query = useDeferredValue(q);
  const qc = useQueryClient();
  const users = useQuery({ queryKey: ["admin", "users", query], queryFn: () => api<AdminUser[]>(`/api/admin/users?q=${encodeURIComponent(query)}`) });
  const setPlan = useMutation({
    mutationFn: ({ id, plan }: { id: string; plan: string }) => api(`/api/admin/users/${id}`, { method: "PATCH", json: { plan, days: 30 } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin"] }),
  });

  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="display text-[32px]">Users</h2>
        <label className="sr-only" htmlFor="user-q">Search users</label>
        <input id="user-q" className={cx(inputCls, "max-w-xs rounded-full")} placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {setPlan.error && <p className="mt-2 text-[14px] font-semibold">{setPlan.error.message}</p>}
      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-[14px]">
          <thead className="text-[13px] text-muted">
            <tr className="border-b border-line">
              {["User", "Joined", "Companies", "Emails sent", "Plan"].map((h) => (
                <th key={h} className="py-2 pr-4 font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {users.data?.length === 0 && (
              <tr><td colSpan={5} className="py-6 text-muted">No users match.</td></tr>
            )}
            {users.data?.map((u) => (
              <tr key={u.id}>
                <td className="py-3 pr-4">
                  <span className="block font-semibold">{u.name}</span>
                  <span className="text-[13px] text-muted">{u.email}</span>
                </td>
                <td className="pr-4 text-muted">{timeAgo(u.createdAt)}</td>
                <td className="tabular pr-4">{u.companies}</td>
                <td className="tabular pr-4">{u.sent}</td>
                <td className="pr-4">
                  <label className="sr-only" htmlFor={`plan-${u.id}`}>Plan for {u.email}</label>
                  <select
                    id={`plan-${u.id}`}
                    value={u.plan ?? "free"}
                    disabled={setPlan.isPending}
                    onChange={(e) => setPlan.mutate({ id: u.id, plan: e.target.value })}
                    className="h-8 rounded-full border border-line bg-sheet px-2.5 text-[13px] font-semibold"
                  >
                    <option value="free">Free</option>
                    <option value="pro">Pro, 30 days</option>
                    <option value="lifetime">Lifetime</option>
                  </select>
                  {u.plan === "pro" && u.periodEnd && <span className="ml-2 text-[12px] text-muted">until {shortDate(u.periodEnd)}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Payments() {
  const payments = useQuery({ queryKey: ["admin", "payments"], queryFn: () => api<AdminPayment[]>("/api/admin/payments") });
  return (
    <Card className="p-6">
      <h2 className="display text-[32px]">Payments</h2>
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
