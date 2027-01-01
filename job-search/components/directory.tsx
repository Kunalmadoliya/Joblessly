"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/client/api";
import type { recommended } from "@/server/modules/directory/directory.service";
import { Button, Empty, Label, PageHeader, Panel, inputCls } from "./ui";

type DirectoryList = Awaited<ReturnType<typeof recommended>>;
type DirectoryItem = DirectoryList["items"][number];

const dirKey = ["directory"] as const;
const useList = (path: "recommended" | "under-contacted" | "trending") =>
  useQuery({ queryKey: [...dirKey, path], retry: false, queryFn: () => api<DirectoryList>(`/api/v1/directory/${path}`) });

export function DirectoryPage() {
  return (
    <div>
      <PageHeader title="Company directory" description="Companies other job seekers searched, with HR mailboxes and numbers listed on their own sites. Only admins see this page." />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-3">
        <Section title="Recommended for you" hint="Fits your profile." path="recommended" />
        <Section title="Few emails yet" hint="Good fits that few people emailed in the last 30 days." path="under-contacted" />
        <Section title="Trending" hint="Added by 3 or more job seekers in the last 30 days." path="trending" />
      </div>
      <Takedown />
    </div>
  );
}

function Section({ title, hint, path }: { title: string; hint: string; path: "recommended" | "under-contacted" | "trending" }) {
  const { data, isLoading } = useList(path);
  const items = data?.items ?? [];
  return (
    <Panel title={title} description={hint}>
      {isLoading ? <Empty>Loading…</Empty> : items.length === 0 ? <Empty>Nothing here yet. Add roles and skills in Profile for better matches.</Empty> : (
        <ul className="space-y-3">
          {items.map((c) => (
            <CompanyCard key={c.id} c={c} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function CompanyCard({ c }: { c: DirectoryItem }) {
  const qc = useQueryClient();
  const [added, setAdded] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const add = useMutation({
    meta: { inline: true },
    mutationFn: () => api<{ companyId: string }>(`/api/v1/directory/companies/${c.id}/add`, { method: "POST" }),
    onSuccess: (r) => {
      setAdded(r.companyId);
      qc.invalidateQueries({ queryKey: ["pipeline"] });
    },
    onError: (e) => setError(e.message),
  });
  const counts = [c.emails && `${c.emails} email${c.emails > 1 ? "s" : ""}`, c.phones && `${c.phones} phone${c.phones > 1 ? "s" : ""}`].filter(Boolean).join(", ");
  return (
    <li className="tile rounded-xl p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold">{c.name}</p>
          <p className="text-[12px] text-muted">{[c.domain, c.industry].filter(Boolean).join(" · ")}</p>
        </div>
        {added ? (
          <Link href={`/app/companies/${added}`} className="shrink-0 text-[13px] font-semibold text-good">Added. Open</Link>
        ) : (
          <Button size="sm" tone="outline" className="shrink-0" disabled={add.isPending} onClick={() => add.mutate()}>{add.isPending ? "Adding…" : "Add to my list"}</Button>
        )}
      </div>
      {c.summary && <p className="mt-2 line-clamp-2 text-[13px] text-muted">{c.summary}</p>}
      <p className="mt-2 text-[12px] text-muted">
        {counts}
        {c.addedBy ? ` · added by ${c.addedBy} job seekers this month` : ""}
      </p>
      {error && <p className="mt-2 text-[13px] font-semibold" role="alert">{error}</p>}
    </li>
  );
}

function Takedown() {
  const [domain, setDomain] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const send = useMutation({
    meta: { inline: true },
    mutationFn: () => api<{ status: string }>("/api/v1/directory/takedown", { method: "POST", json: { domain, reason: "" } }),
    onSuccess: (r) => setDone(r.status === "honored" ? "Removed. Your company's contacts won't be shown again." : "Thanks. We'll review it and remove the contacts if it's your company."),
    onError: (e) => setError(e.message),
  });
  return (
    <details className="mt-8 text-[13px] text-muted">
      <summary className="cursor-pointer font-semibold hover:text-ink">Is this your company? Ask us to remove it</summary>
      {done ? (
        <p className="mt-3 font-semibold text-ink">{done}</p>
      ) : (
        <form
          className="mt-3 flex max-w-md flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            send.mutate();
          }}
        >
          <div className="min-w-0 flex-1">
            <Label htmlFor="td-domain">Company website</Label>
            <input id="td-domain" className={inputCls} value={domain} placeholder="acme.in" onChange={(e) => setDomain(e.target.value)} />
          </div>
          <Button size="sm" type="submit" disabled={send.isPending || domain.trim().length < 3}>Request removal</Button>
          <p className="w-full text-[12px]">Signed in with an email at that domain, it&rsquo;s removed at once. Otherwise we check first.</p>
          {error && <p className="w-full font-semibold text-ink" role="alert">{error}</p>}
        </form>
      )}
    </details>
  );
}

