"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client/api";
import { keys, usePrefetchCompany } from "@/lib/client/queries";
import type { MyCompanies } from "@/lib/data";
import { BrandLoader } from "./brand-loader";
import { contactCount, formatPhone, timeAgo } from "./format";
import { Pager } from "./pager";
import { AnchorButton, ButtonLink, CompanyAvatar, Empty, PageHeader, STATUS_UI, TextLink, cx, inputCls } from "./ui";

type Status = keyof typeof STATUS_UI;
const STATUSES = Object.keys(STATUS_UI) as Status[];
const TYPING_MS = 250;


/** Every company the user searched. The page, filter and search live in the address, so Back returns to the same place. */
export function Companies() {
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const status = STATUSES.find((s) => s === params.get("status"));
  const page = Math.max(1, Number(params.get("page")) || 1);
  const [text, setText] = useState(q);
  const top = useRef<HTMLDivElement>(null);
  const prefetch = usePrefetchCompany();

  const go = (next: { q?: string; status?: Status; page?: number }) => {
    const to = new URLSearchParams(Object.entries({ q: next.q ?? q, status: "status" in next ? next.status : status, page: next.page && next.page > 1 ? next.page : undefined }).flatMap(([k, v]) => (v ? [[k, String(v)]] : [])));
    window.history.replaceState(null, "", to.size ? `?${to}` : location.pathname);
  };
  const search = useRef(go);
  useEffect(() => {
    search.current = go;
  });
  useEffect(() => {
    if (text.trim() === q) return;
    const t = setTimeout(() => search.current({ q: text.trim() }), TYPING_MS);
    return () => clearTimeout(t);
  }, [text, q]);

  const { data, error, isPlaceholderData } = useQuery({
    queryKey: [...keys.companies, { q, status, page }],
    queryFn: () => api<MyCompanies>(`/api/companies?${new URLSearchParams({ q, page: String(page), ...(status ? { status } : {}) })}`),
    placeholderData: keepPreviousData,
  });

  if (error) return <p className="text-[14px] font-medium" role="alert">{error.message}</p>;
  if (!data) return <BrandLoader />;
  const first = (data.page - 1) * data.perPage;
  const filtered = q !== "" || status !== undefined;

  return (
    <div>
      <PageHeader
        title="Companies"
        description="Every company you searched."
        wideActions
        className="!mb-4"
        actions={
          <form role="search" className="w-full sm:w-72" onSubmit={(e) => { e.preventDefault(); go({ q: text.trim() }); }}>
            <label htmlFor="find" className="sr-only">Search your companies</label>
            <input id="find" type="search" maxLength={120} className={inputCls} placeholder="Search your companies" value={text} onChange={(e) => setText(e.target.value)} />
          </form>
        }
      />
      <div ref={top} className="mb-4 flex scroll-mt-24 flex-wrap gap-2" role="group" aria-label="Filter by status">
        {([undefined, ...STATUSES] as const).map((s) => {
          const on = s === status;
          const n = s ? (data.counts[s] ?? 0) : data.counts.all;
          return (
            <button
              key={s ?? "all"}
              aria-pressed={on}
              onClick={() => go({ status: s })}
              className={cx("inline-flex h-9 items-center gap-2 rounded-[10px] px-3.5 text-[13.5px] font-medium transition-colors max-lg:h-11", on ? "bg-brand-tint text-brand-soft shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-brand)_30%,transparent)]" : "chip")}
            >
              {s ? STATUS_UI[s].label : "All"}
              <span className={cx("tabular", on ? "opacity-70" : "text-muted")}>{n}</span>
            </button>
          );
        })}
      </div>

      <section className={cx("surface rounded-card px-4 py-2 transition-opacity md:px-6 md:py-4", isPlaceholderData && "opacity-60")} aria-busy={isPlaceholderData}>
        {data.rows.length === 0 ? (
          <div className="py-14 text-center">
            <p className="text-[15px] font-medium">{filtered ? "Nothing matches" : "No companies yet"}</p>
            <Empty className="mt-1">{filtered ? "Try another name or status." : <><TextLink href="/app">Search a company</TextLink> and it shows up here.</>}</Empty>
          </div>
        ) : (
          <>
            <table className="w-full text-left text-[14px]">
              <thead className="max-md:sr-only">
                <tr className="border-b border-line text-[13px] text-muted">
                  {["Company", "Contacts", "Status", "Searched"].map((h) => <th key={h} className={cx("pb-3 pr-4 font-medium", h === "Searched" && "max-lg:hidden")}>{h}</th>)}
                  <th className="pb-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.rows.map((c) => (
                  <tr key={c.id} className="relative" onPointerEnter={() => prefetch(c.id)}>
                    <td className="w-full max-w-0 py-3.5 pr-4">
                      <div className="flex items-center gap-3.5">
                        <CompanyAvatar name={c.name} className="!size-10" />
                        <div className="min-w-0">
                          {/* The whole row opens the company. Buttons sit above it. */}
                          <Link href={`/app/companies/${c.id}`} className="block truncate text-[15px] font-medium after:absolute after:inset-0">{c.name}</Link>
                          <p className="truncate text-[13px] text-muted">{c.domain}</p>
                          <p className="tabular text-[13px] text-muted md:hidden">{contactCount(c)}</p>
                        </div>
                      </div>
                    </td>
                    <td className="tabular whitespace-nowrap py-3.5 pr-6 text-muted max-md:hidden">{contactCount(c)}</td>
                    <td className="whitespace-nowrap py-3.5 pr-6 max-md:hidden">
                      <span className="inline-flex items-center gap-2"><span aria-hidden className={cx("gloss size-2.5 rounded-full", STATUS_UI[c.status].gloss)} />{STATUS_UI[c.status].label}</span>
                    </td>
                    <td className="tabular whitespace-nowrap py-3.5 pr-6 text-muted max-lg:hidden">{timeAgo(c.searchedAt)}</td>
                    <td className="py-3.5">
                      <div className="relative z-10 flex justify-end gap-2">
                        {c.phone ? (
                          <AnchorButton size="sm" href={`tel:${c.phone}`} aria-label={`Call ${c.name}, ${formatPhone(c.phone)}`}>Call</AnchorButton>
                        ) : (
                          c.emails > 0 && <ButtonLink size="sm" href={`/app/companies/${c.id}?write=1`} aria-label={`Write email to ${c.name}`}>Email</ButtonLink>
                        )}
                        <ButtonLink size="sm" tone="outline" className="max-md:hidden" href={`/app/companies/${c.id}`} aria-label={`Open ${c.name}`}>Open</ButtonLink>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line py-3.5">
              <span className="tabular text-[13px] text-muted">{first + 1} to {first + data.rows.length} of {data.total}</span>
              <Pager
                label="Companies pages"
                page={data.page}
                pages={data.pages}
                busy={isPlaceholderData}
                onChange={(n) => {
                  go({ page: n });
                  if (top.current && top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView({ block: "start" });
                }}
              />
            </div>
          </>
        )}
      </section>
    </div>
  );
}
