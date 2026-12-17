"use client";

import { LayoutGroup, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import type { Jsonify } from "@/lib/client/api";
import { useMoveEntry, usePipeline } from "@/lib/client/queries";
import type { PipelineRow } from "@/lib/data";
import { formatPhone, shortDate } from "./format";
import { SPRING } from "./motion";
import { PageHeader, STATUS_UI, cx } from "./ui";

type Row = Jsonify<PipelineRow>;
type Status = Row["status"];

const COLUMNS: { status: Status; empty: string }[] = [
  { status: "to_call", empty: "Search a company or import a list to fill this." },
  { status: "called", empty: "Log a call and it moves here." },
  { status: "awaiting", empty: "Companies you've emailed wait here." },
  { status: "selected", empty: "Offers and next rounds land here." },
  { status: "rejected", empty: "Declines go here, so you can stop waiting." },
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
        description="Every company you've found, by where it stands. Drag a card to another column, or pick a status on the card."
        actions={total > 0 ? <span className="tabular text-[14px] text-muted">{total} {total === 1 ? "company" : "companies"}</span> : null}
      />
      {move.error && <p className="-mt-4 mb-4 text-[14px] font-semibold" role="alert">{move.error.message}</p>}

      <LayoutGroup>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2 xl:grid-cols-5">
          {COLUMNS.map((col) => {
            const items = (data ?? []).filter((r) => r.status === col.status);
            const highlight = col.status === "selected";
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
                  "min-h-44 rounded-card p-2.5 transition-[background-color,box-shadow] duration-150",
                  over === col.status ? "bg-line ring-2 ring-ink/15" : "bg-paper",
                )}
              >
                <h2 className="flex items-center gap-2 px-2 pb-3 pt-1.5 text-[14px] font-semibold">
                  <span aria-hidden className={cx("size-2 rounded-full", highlight ? "bg-brand" : col.status === "rejected" ? "bg-line-strong" : "bg-ink/70")} />
                  {STATUS_UI[col.status].label}
                  <span className="tabular ml-auto font-normal text-muted">{items.length}</span>
                </h2>
                <ul className="space-y-2">
                  {isLoading && <li className="h-24 animate-pulse rounded-[16px] bg-sheet/70 motion-reduce:animate-none" />}
                  {!isLoading && items.length === 0 && <li className="px-2 pb-2 text-[13px] text-muted">{col.empty}</li>}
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
  return (
    // layoutId: when a card's status changes, it glides from its old column to the new one.
    <motion.li layoutId={`entry-${row.id}`} layout transition={SPRING} className="list-none">
      <div
        draggable
        onDragStart={(e) => e.dataTransfer.setData("text/entry", row.id)}
        className={cx(
          "cursor-grab rounded-[16px] border border-transparent bg-sheet p-4 shadow-[0_1px_2px_rgb(28_25_23/0.06)] transition-[border-color] duration-150 hover:border-line-strong active:cursor-grabbing",
          row.status === "selected" && "border-brand/40",
        )}
      >
        <Link href={`/app/companies/${row.company.id}`} className={cx("block font-semibold leading-snug hover:underline", rejected && "text-muted line-through")}>
          {row.company.name}
        </Link>
        <p className="truncate text-[12.5px] text-muted">{row.company.industry ?? row.company.domain}</p>
        {row.contact?.value && (
          <p className="tabular mt-2.5 truncate text-[13px]">
            {row.contact.kind === "phone" ? (
              <a href={`tel:${row.contact.value}`} className="font-semibold hover:text-brand">{formatPhone(row.contact.value)}</a>
            ) : (
              <span className="text-muted">{row.contact.value}</span>
            )}
          </p>
        )}
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className={cx("truncate text-[12px]", overdue ? "font-semibold text-brand" : "text-muted")}>
            {row.company.crawlStatus === "crawling" ? "Reading site…" : row.nextFollowUpAt ? (overdue ? "Follow up now" : `Follow up ${shortDate(row.nextFollowUpAt)}`) : ""}
          </span>
          <label className="sr-only" htmlFor={`mv-${row.id}`}>Move {row.company.name}</label>
          <select
            id={`mv-${row.id}`}
            value={row.status}
            onChange={(e) => onMove(e.target.value as Status)}
            className="h-7 shrink-0 rounded-full border border-line bg-sheet px-2 text-[12px] font-semibold transition-colors hover:border-ink"
          >
            {COLUMNS.map((c) => (
              <option key={c.status} value={c.status}>{STATUS_UI[c.status].label}</option>
            ))}
          </select>
        </div>
      </div>
    </motion.li>
  );
}
