"use client";

import Link from "next/link";
import { useState } from "react";
import type { Jsonify } from "@/lib/client/api";
import { useMoveEntry, usePipeline } from "@/lib/client/queries";
import type { PipelineRow } from "@/lib/data";
import { formatPhone, shortDate } from "./format";
import { STATUS_UI, cx } from "./ui";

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

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="display text-[clamp(2.6rem,6vw,4.5rem)]">Board.</h1>
        <p className="text-[14px] text-muted">Drag a card, or use the menu on it.</p>
      </div>
      {move.error && <p className="mt-2 text-[14px] font-semibold" role="alert">{move.error.message}</p>}

      <div className="stagger mt-8 grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2 xl:grid-cols-5">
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
              className={cx("min-h-40 rounded-card p-2.5 transition-colors", over === col.status ? "bg-line" : "bg-paper", col.status === "selected" && "bg-ink")}
            >
              <h2 className={cx("flex items-baseline justify-between px-2 pb-3 pt-1.5 text-[14px] font-semibold", col.status === "selected" && "text-sheet")}>
                {STATUS_UI[col.status].label}
                <span className="tabular font-normal opacity-60">{items.length}</span>
              </h2>
              <ul className="space-y-2">
                {isLoading && <li className="h-24 rounded-[16px] bg-sheet/60" />}
                {!isLoading && items.length === 0 && <li className={cx("px-2 pb-2 text-[13px]", col.status === "selected" ? "text-veil" : "text-muted")}>{col.empty}</li>}
                {items.map((r) => (
                  <Card key={r.id} row={r} onMove={(status) => move.mutate({ id: r.id, status })} />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function Card({ row, onMove }: { row: Row; onMove: (s: Status) => void }) {
  const rejected = row.status === "rejected";
  const overdue = row.nextFollowUpAt && new Date(row.nextFollowUpAt) < new Date();
  return (
    <li draggable onDragStart={(e) => e.dataTransfer.setData("text/entry", row.id)} className="cursor-grab rounded-[16px] bg-sheet p-4 active:cursor-grabbing">
      <Link href={`/app/companies/${row.company.id}`} className={cx("block font-semibold leading-snug hover:underline", rejected && "text-muted line-through")}>
        {row.company.name}
      </Link>
      <p className="truncate text-[12.5px] text-muted">{row.company.industry ?? row.company.domain}</p>
      {row.contact?.value && (
        <p className="tabular mt-2.5 truncate text-[13px]">
          {row.contact.kind === "phone" ? <a href={`tel:${row.contact.value}`} className="font-semibold">{formatPhone(row.contact.value)}</a> : row.contact.value}
        </p>
      )}
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className={cx("text-[12px]", overdue ? "font-semibold" : "text-muted")}>
          {row.company.crawlStatus === "crawling" ? "Reading site…" : row.nextFollowUpAt ? (overdue ? "Follow up now" : `Follow up ${shortDate(row.nextFollowUpAt)}`) : ""}
        </span>
        <label className="sr-only" htmlFor={`mv-${row.id}`}>Move {row.company.name}</label>
        <select id={`mv-${row.id}`} value={row.status} onChange={(e) => onMove(e.target.value as Status)} className="h-7 rounded-full border border-line bg-sheet px-2 text-[12px] font-semibold">
          {COLUMNS.map((c) => (
            <option key={c.status} value={c.status}>{STATUS_UI[c.status].label}</option>
          ))}
        </select>
      </div>
    </li>
  );
}
