"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/client/api";
import { useUsage } from "@/lib/client/queries";
import type { recommended, teaser } from "@/server/modules/directory/directory.service";
import { Button, ButtonLink, Empty, Label, PageHeader, Panel, cx, inputCls } from "./ui";

type DirectoryList = Awaited<ReturnType<typeof recommended>>;
type DirectoryItem = DirectoryList["items"][number];
type Teaser = Awaited<ReturnType<typeof teaser>>;

const dirKey = ["directory"] as const;
const useList = (path: "recommended" | "under-contacted" | "trending", enabled: boolean) =>
  useQuery({ queryKey: [...dirKey, path], enabled, retry: false, queryFn: () => api<DirectoryList>(`/api/v1/directory/${path}`) });

/** Pro and Power: companies from the shared directory, added to the list without a search credit. */
export function DirectoryPage() {
  const { data: u } = useUsage();
  const paid = u ? u.plan === "pro" || u.plan === "power" || u.meters.site.unlimited === true : false;
  const rec = useList("recommended", paid);
  const locked = rec.error instanceof ApiError && rec.error.status === 402;

  return (
    <div>
      <PageHeader title="Company directory" description="Companies other job seekers searched, with HR mailboxes and numbers listed on their own sites. Adding one uses no search credit." />
      {!u ? null : !paid || locked ? (
        <div className="space-y-5">
          <DirectoryTeaser />
          <Panel title="In the Pro and Power plans">
            <p className="text-[14px] text-muted">See companies that match your profile, what&rsquo;s trending, and companies few people have emailed yet. Pro adds 100 a month, Power 300.</p>
            <ButtonLink href="/app/billing" className="mt-4" size="sm">See plans</ButtonLink>
          </Panel>
        </div>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-3">
          <Section title="Recommended for you" hint="Fits your profile." path="recommended" />
          <Section title="Few emails yet" hint="Good fits that few people emailed in the last 30 days." path="under-contacted" />
          <Section title="Trending" hint="Added by 3 or more job seekers in the last 30 days." path="trending" />
        </div>
      )}
      <Takedown />
    </div>
  );
}

function Section({ title, hint, path }: { title: string; hint: string; path: "recommended" | "under-contacted" | "trending" }) {
  const { data, isLoading } = useList(path, true);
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

const track = (event: "teaser_viewed" | "teaser_dismissed" | "upgrade_clicked") =>
  api("/api/v1/directory/teaser/events", { method: "POST", json: { event } }).catch(() => undefined);

/**
 * Free and Student: real directory matches for the profile. Every contact arrives masked from
 * the server. Shown only with 5 or more real matches; at most 3 cards, each dismissible.
 */
export function DirectoryTeaser({ className }: { className?: string }) {
  const { data } = useQuery({ queryKey: [...dirKey, "teaser"], retry: false, staleTime: 10 * 60_000, queryFn: () => api<Teaser>("/api/v1/directory/teaser") });
  const [hidden, setHidden] = useState<number[]>([]);
  const viewed = useRef(false);
  const show = data?.show === true;
  useEffect(() => {
    if (show && !viewed.current) {
      viewed.current = true;
      void track("teaser_viewed");
    }
  }, [show]);
  if (!data || data.show !== true) return null;
  const cards = data.cards.map((c, i) => ({ ...c, i })).filter((c) => !hidden.includes(c.i));
  if (!cards.length) return null;

  return (
    <section className={cx("surface rounded-card p-6", className)} aria-label="Contacts that match your profile">
      <p className="text-[15px] font-semibold">{data.lines[0]}</p>
      <p className="mt-1 text-[13px] text-muted">{data.lines.slice(1).join(" ")}</p>
      <ul className="mt-4 grid gap-3 md:grid-cols-3">
        {cards.map((c) => (
          <li key={c.i} className="tile relative rounded-xl p-4">
            <button
              aria-label="Dismiss"
              className="absolute right-2 top-2 grid size-7 place-items-center rounded-full text-muted hover:text-ink"
              onClick={() => {
                setHidden((h) => [...h, c.i]);
                void track("teaser_dismissed");
              }}
            >
              ×
            </button>
            <p className="pr-6 text-[14px] font-semibold">{c.companyName}</p>
            <p className="text-[12px] text-muted">{c.roleLabel}</p>
            <p className="tabular mt-2 text-[14px]">{c.masked}</p>
            <ButtonLink href="/app/billing" size="sm" className="mt-3" onClick={() => void track("upgrade_clicked")}>Upgrade to see it</ButtonLink>
          </li>
        ))}
      </ul>
    </section>
  );
}
