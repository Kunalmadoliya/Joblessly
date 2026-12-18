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

const COLUMNS: { status: Status; empty: string; dot: string }[] = [
  { status: "to_call", empty: "Search a company to add it.", dot: "bg-line-strong" },
  { status: "called", empty: "Called companies.", dot: "bg-brand" },
  { status: "awaiting", empty: "Waiting on a reply.", dot: "bg-brand/50" },
  { status: "selected", empty: "Offers and next rounds.", dot: "bg-good" },
  { status: "rejected", empty: "Closed ones.", dot: "bg-muted/50" },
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
                  "flex w-[78vw] max-w-[300px] shrink-0 snap-start flex-col rounded-[18px] border p-2 transition-[background-color,border-color] duration-150 xl:w-auto xl:max-w-none",
                  over === col.status ? "border-brand/50 bg-brand-tint" : "border-line bg-paper/70",
                )}
              >
                <h2 className="flex items-center gap-2 px-2 pb-2.5 pt-1.5 text-[13px] font-medium">
                  <span aria-hidden className={cx("size-2 rounded-full", col.dot)} />
                  {STATUS_UI[col.status].label}
                  <span className="tabular ml-auto rounded-full bg-sheet px-2 py-0.5 text-[12px] text-muted ring-1 ring-line">{items.length}</span>
                </h2>
                <ul className="flex flex-col gap-2">
                  {isLoading && <li className="h-24 animate-pulse rounded-[14px] bg-sheet motion-reduce:animate-none" />}
                  {!isLoading && items.length === 0 && (
                    <li className="rounded-[14px] border border-dashed border-line-strong/70 px-3 py-5 text-center text-[12.5px] text-muted">{col.empty}</li>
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
        className="cursor-grab rounded-[14px] border border-line bg-sheet p-3.5 shadow-[0_1px_2px_rgb(16_32_52/0.04)] transition-[border-color,box-shadow] duration-150 hover:border-line-strong hover:shadow-[0_4px_14px_-6px_rgb(16_32_52/0.16)] active:cursor-grabbing"
      >
        <Link href={`/app/companies/${row.company.id}`} className={cx("block text-[14px] font-medium leading-snug hover:text-brand", rejected && "text-muted line-through")}>
          {row.company.name}
        </Link>
        <p className="truncate text-[12px] text-muted">{row.company.industry ?? row.company.domain}</p>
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
            className="h-7 shrink-0 cursor-pointer rounded-full border border-line bg-sheet px-2 text-[12px] text-ink-soft transition-colors hover:border-line-strong"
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
