"use client";

import { LayoutGroup, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import type { Jsonify } from "@/lib/client/api";
import { useMoveEntry, usePipeline } from "@/lib/client/queries";
import type { PipelineRow } from "@/lib/data";
import { formatPhone, shortDate } from "./format";
import { SPRING } from "./motion";
import { ButtonLink, PageHeader, STATUS_UI, cx } from "./ui";

type Row = Jsonify<PipelineRow>;
type Status = Row["status"];

const COLUMNS: { status: Status; empty: string }[] = [
  { status: "to_call", empty: "Search a company to add it." },
  { status: "called", empty: "Called companies." },
  { status: "awaiting", empty: "Waiting on a reply." },
  { status: "selected", empty: "Offers and next rounds." },
  { status: "rejected", empty: "Closed ones." },
];

export function Board() {
  const { data, isLoading } = usePipeline();
  const move = useMoveEntry();
  const [over, setOver] = useState<Status | null>(null);
  const total = data?.length ?? 0;

  return (
    <div>
      <PageHeader
        title="Board"
        description={total > 0 ? `${total} ${total === 1 ? "company" : "companies"}. Drag a card, or use its menu.` : "Every company you find lands here."}
        actions={total === 0 && !isLoading ? <ButtonLink href="/app">Search a company</ButtonLink> : null}
      />
      {move.error && <p className="-mt-3 mb-4 text-[14px] font-medium text-brand" role="alert">{move.error.message}</p>}

      <LayoutGroup>
        {/* Phones and tablets swipe between columns; wide screens see all five. */}
        <div className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-3 [scrollbar-width:thin] md:-mx-8 md:px-8 xl:mx-0 xl:grid xl:grid-cols-5 xl:overflow-visible xl:px-0 xl:pb-0">
          {COLUMNS.map((col) => {
            const items = (data ?? []).filter((r) => r.status === col.status);
            return (
              <section
                key={col.status}
                aria-label={STATUS_UI[col.status].label}
                onDragOver={(e) => {
                  e.preventDefault();
                  setOver(col.status);
                }}
                onDragLeave={() => setOver(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setOver(null);
                  const id = e.dataTransfer.getData("text/entry");
                  if (id) move.mutate({ id, status: col.status });
                }}
                className={cx(
                  "surface flex min-h-[340px] w-[78vw] max-w-[300px] shrink-0 snap-start flex-col rounded-[24px] p-2.5 xl:min-h-[calc(100svh-220px)] outline-2 outline-offset-2 transition-[outline-color] duration-150 xl:w-auto xl:max-w-none",
                  over === col.status ? "outline outline-brand/60" : "outline-transparent",
                )}
              >
                <h2 className="flex items-center gap-2.5 px-2 pb-3 pt-2 font-display text-[15px] font-medium">
                  <span aria-hidden className={cx("gloss size-3 rounded-full", STATUS_UI[col.status].gloss)} />
                  {STATUS_UI[col.status].label}
                  <span className="chip tabular ml-auto grid h-7 min-w-7 place-items-center rounded-full px-2 text-[12px] text-muted">{items.length}</span>
                </h2>
                <ul className="flex flex-col gap-2.5">
                  {isLoading && <li className="tile h-24 animate-pulse rounded-[18px] motion-reduce:animate-none" />}
                  {!isLoading && items.length === 0 && (
                    <li className="well rounded-[18px] px-3 py-5 text-center text-[12.5px] text-muted">{col.empty}</li>
                  )}
                  {items.map((r) => (
                    <Card key={r.id} row={r} onMove={(status) => move.mutate({ id: r.id, status })} />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      </LayoutGroup>
    </div>
  );
}

function Card({ row, onMove }: { row: Row; onMove: (s: Status) => void }) {
  const rejected = row.status === "rejected";
  const overdue = row.nextFollowUpAt && new Date(row.nextFollowUpAt) < new Date();
  const note = row.company.crawlStatus === "crawling" ? "Reading site…" : row.nextFollowUpAt ? (overdue ? "Follow up now" : `Follow up ${shortDate(row.nextFollowUpAt)}`) : null;
  return (
    // layoutId: when a card's status changes, it glides from its old column to the new one.
    <motion.li layoutId={`entry-${row.id}`} layout transition={SPRING} className="list-none">
      <div
        draggable
        onDragStart={(e) => e.dataTransfer.setData("text/entry", row.id)}
        className="tile tile-hover cursor-grab rounded-[18px] p-3.5 active:cursor-grabbing"
      >
        <div className="flex items-center gap-2.5">
          <span aria-hidden className={cx("gloss grid size-8 shrink-0 place-items-center rounded-full text-[13px] font-semibold uppercase", STATUS_UI[row.status].gloss)}>{row.company.name[0]}</span>
          <div className="min-w-0">
            <Link href={`/app/companies/${row.company.id}`} className={cx("block truncate text-[14px] font-medium leading-snug hover:text-brand", rejected && "text-muted line-through")}>
              {row.company.name}
            </Link>
            <p className="truncate text-[12px] text-muted">{row.company.industry ?? row.company.domain}</p>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="tabular min-w-0 truncate text-[13px]">
            {row.contact?.value ? (
              row.contact.kind === "phone" ? (
                <a href={`tel:${row.contact.value}`} className="font-medium text-brand">{formatPhone(row.contact.value)}</a>
              ) : (
                <span className="text-ink-soft" title={row.contact.value}>{row.contact.value}</span>
              )
            ) : (
              <span className="text-muted">No contact yet</span>
            )}
          </span>
          <label className="sr-only" htmlFor={`mv-${row.id}`}>Move {row.company.name}</label>
          <select
            id={`mv-${row.id}`}
            value={row.status}
            onChange={(e) => onMove(e.target.value as Status)}
            className="chip h-7 shrink-0 cursor-pointer rounded-full px-2.5 text-[12px] text-ink-soft"
          >
            {COLUMNS.map((c) => (
              <option key={c.status} value={c.status}>{STATUS_UI[c.status].label}</option>
            ))}
          </select>
        </div>
        {note && <p className={cx("mt-2 truncate text-[12px]", overdue ? "font-medium text-brand" : "text-muted")}>{note}</p>}
      </div>
    </motion.li>
  );
}
