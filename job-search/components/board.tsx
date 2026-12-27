"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type DragEvent, type MouseEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import type { Jsonify } from "@/lib/client/api";
import { useMoveEntry, usePipeline } from "@/lib/client/queries";
import type { PipelineRow } from "@/lib/data";
import { formatPhone, shortDate } from "./format";
import { BrandLoader } from "./brand-loader";
import { cardsIn, columnAt, glide, saveSpots, where, type Point } from "./glide";
import { AnchorButton, Button, ButtonLink, CompanyAvatar, PageHeader, STATUS_UI, cx } from "./ui";

type Row = Jsonify<PipelineRow>;
type Status = Row["status"];
type Drag = { el: HTMLElement; row: Row; x: number; y: number; moved: boolean };

const COLUMNS: { status: Status; empty: string }[] = [
  { status: "to_call", empty: "Search a company to add it." },
  { status: "called", empty: "Called companies." },
  { status: "awaiting", empty: "Waiting on a reply." },
  { status: "selected", empty: "Offers and next rounds." },
  { status: "rejected", empty: "Closed ones." },
];

/* Five columns need about 900px. With less room (phones, tablets) the page shows one status at a time, so nothing scrolls sideways. */
export function Board() {
  const { data, isLoading } = usePipeline();
  const move = useMoveEntry();
  const [over, setOver] = useState<Status | null>(null);
  const [picked, setPicked] = useState<Status | null>(null);
  const [moving, setMoving] = useState<Row | null>(null);
  const total = data?.length ?? 0;
  const inColumn = (s: Status) => (data ?? []).filter((r) => r.status === s);
  const active = picked ?? COLUMNS.find((c) => inColumn(c.status).length > 0)?.status ?? "to_call";

  const root = useRef<HTMLDivElement>(null);
  const spots = useRef(new Map<string, Point>());
  const drag = useRef<Drag | null>(null);
  const dragged = useRef(false);

  useLayoutEffect(() => {
    for (const el of cardsIn(root.current)) {
      const from = spots.current.get(el.dataset.card!);
      if (from) glide(el, from);
    }
    saveSpots(root.current, spots.current);
  }, [data]);
  // Resizing or picking another status moves cards too, but nobody moved them: just note the new places.
  useEffect(() => {
    if (!root.current) return;
    const note = new ResizeObserver(() => {
      if (!drag.current) saveSpots(root.current, spots.current);
    });
    note.observe(root.current);
    return () => note.disconnect();
  }, [active, isLoading]);

  const columns = () => [...(root.current?.querySelectorAll<HTMLElement>("[data-status]") ?? [])].filter((c) => c.offsetParent);
  const statusAt = (x: number, y: number) => {
    const open = columns();
    return (open[columnAt(open, x, y)]?.dataset.status ?? null) as Status | null;
  };
  const release = (e: PointerEvent, cancelled = false) => {
    const d = drag.current;
    drag.current = null;
    setOver(null);
    if (!d?.moved) return;
    const to = cancelled ? null : statusAt(e.clientX, e.clientY);
    const rest = where(d.el);
    const from = { x: rest.x + e.pageX - d.x, y: rest.y + e.pageY - d.y };
    if (!to || to === d.row.status) {
      d.el.style.transform = "";
      delete d.el.dataset.held;
      return glide(d.el, from);
    }
    // It stays under the pointer until the list updates, then glides from here into its new column.
    spots.current.set(d.row.id, from);
    move.mutate({ id: d.row.id, status: to });
  };
  const dragProps = (row: Row) => ({
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      dragged.current = false;
      if (e.button !== 0 || (e.target as Element).closest("select") || columns().length < 2) return;
      drag.current = { el: e.currentTarget, row, x: e.pageX, y: e.pageY, moved: false };
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const d = drag.current;
      if (!d) return;
      // The button came up somewhere outside the card.
      if (!d.moved && e.buttons === 0) return void (drag.current = null);
      const [dx, dy] = [e.pageX - d.x, e.pageY - d.y];
      if (!d.moved) {
        if (Math.hypot(dx, dy) < 5) return;
        // Captured only now, so a plain click still reaches the link inside.
        d.el.setPointerCapture(e.pointerId);
        d.moved = dragged.current = true;
        d.el.dataset.held = "";
      }
      d.el.style.transform = `translate(${dx}px, ${dy}px) rotate(2deg)`;
      setOver(statusAt(e.clientX, e.clientY));
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => release(e),
    onPointerCancel: (e: PointerEvent<HTMLElement>) => release(e, true),
    onClickCapture: (e: MouseEvent) => {
      if (!dragged.current) return;
      e.preventDefault();
      e.stopPropagation();
    },
    onDragStart: (e: DragEvent) => e.preventDefault(),
  });

  if (isLoading) return <BrandLoader />;
  return (
    <div className="@container">
      <PageHeader
        title="Board"
        className="!mb-5"
        description={total > 0 ? `${total} ${total === 1 ? "company" : "companies"}` : "Every company you find lands here."}
        actions={total === 0 ? <ButtonLink href="/app">Search a company</ButtonLink> : null}
      />
      {move.error && <p className="-mt-2 mb-4 text-[14px] font-medium" role="alert">{move.error.message}</p>}

      <div role="tablist" aria-label="Status" className="surface mb-3 grid grid-cols-5 gap-1 rounded-2xl p-1 @min-[900px]:hidden">
        {COLUMNS.map(({ status }) => {
          const on = status === active;
          return (
            <button key={status} role="tab" aria-selected={on} onClick={() => setPicked(status)} className={cx("rounded-xl px-0.5 py-2 text-center text-[11.5px] font-medium transition-colors", on ? "bg-brand-tint text-brand-soft" : "text-muted")}>
              <span className={cx("tabular block text-[16px] font-semibold leading-tight", !on && "text-ink")}>{inColumn(status).length}</span>
              {STATUS_UI[status].label}
            </button>
          );
        })}
      </div>

        <div ref={root} className="relative @min-[900px]:grid @min-[900px]:grid-cols-5 @min-[900px]:gap-3">
          {COLUMNS.map((col) => {
            const items = inColumn(col.status);
            return (
              <section
                key={col.status}
                aria-label={STATUS_UI[col.status].label}
                data-status={col.status}
                className={cx(
                  "outline-2 outline-offset-2 transition-[outline-color] duration-150 @min-[900px]:surface @min-[900px]:block @min-[900px]:min-h-[calc(100svh-170px)] @min-[900px]:rounded-xl @min-[900px]:p-2",
                  col.status !== active && "hidden",
                  over === col.status ? "outline outline-brand/60" : "outline-transparent",
                )}
              >
                <h2 className="hidden items-center gap-2 px-2 pb-3 pt-2 text-[14px] font-medium @min-[900px]:flex">
                  <span aria-hidden className={cx("gloss size-2.5 rounded-full", STATUS_UI[col.status].gloss)} />
                  {STATUS_UI[col.status].label}
                  <span className="tabular ml-auto text-[12.5px] text-muted">{items.length}</span>
                </h2>
                <ul className="grid gap-2.5 @min-[620px]:grid-cols-2 @min-[900px]:grid-cols-1 @min-[900px]:gap-2">
                  {items.length === 0 && <li className="col-span-full rounded-xl px-3 py-10 text-center text-[13px] text-muted @min-[900px]:py-6">{col.empty}</li>}
                  {items.map((r) => (
                    <Card key={r.id} row={r} onMove={(status) => move.mutate({ id: r.id, status })} onPick={() => setMoving(r)} drag={dragProps(r)} />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      {moving && <MoveSheet row={moving} onMove={(status) => move.mutate({ id: moving.id, status })} onClose={() => setMoving(null)} />}
    </div>
  );
}

function Card({ row, onMove, onPick, drag }: { row: Row; onMove: (s: Status) => void; onPick: () => void; drag: ComponentProps<"li"> }) {
  const overdue = row.nextFollowUpAt && new Date(row.nextFollowUpAt) < new Date();
  const note = row.company.crawlStatus === "crawling" ? "Reading site…" : row.nextFollowUpAt ? (overdue ? "Follow up now" : `Follow up ${shortDate(row.nextFollowUpAt)}`) : null;
  const href = `/app/companies/${row.company.id}`;
  const phone = row.contact?.kind === "phone" ? row.contact.value : null;
  const contact = phone ? formatPhone(phone) : (row.contact?.value ?? "No contact yet");
  return (
    <li {...drag} data-card={row.id} className="group min-w-0 list-none data-held:relative data-held:z-30 @min-[900px]:touch-pan-y @min-[900px]:select-none">
      <div className="surface rounded-2xl p-3.5 @min-[900px]:tile @min-[900px]:tile-hover @min-[900px]:cursor-grab @min-[900px]:rounded-xl @min-[900px]:p-3 @min-[900px]:active:cursor-grabbing group-data-held:!bg-sheet group-data-held:!shadow-[0_0_0_1px_var(--color-line-strong),0_22px_40px_-16px_rgb(16_32_52/0.45)]">
        <div className="flex items-center gap-3 @min-[900px]:gap-2.5">
          <CompanyAvatar name={row.company.name} className="@min-[900px]:!size-8 @min-[900px]:!text-[13px]" />
          <div className="min-w-0 flex-1">
            <Link href={href} className={cx("block truncate text-[14.5px] font-medium leading-snug hover:text-brand @min-[900px]:text-[14px]", row.status === "rejected" && "text-muted line-through")}>
              {row.company.name}
            </Link>
            <p className="tabular truncate text-[12.5px] text-muted" title={contact}>{contact}</p>
          </div>
          {note && <span className={cx("shrink-0 rounded-md px-2 py-0.5 text-[11.5px] font-medium @min-[900px]:hidden", overdue ? "bg-brand-tint text-brand-soft" : "bg-paper text-muted")}>{note}</span>}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 @min-[900px]:hidden">
          {phone ? <AnchorButton href={`tel:${phone}`}>Call</AnchorButton> : <ButtonLink href={href}>{row.contact ? "Email" : "Open"}</ButtonLink>}
          <Button tone="outline" aria-haspopup="dialog" aria-label={`Move ${row.company.name}`} onClick={onPick}>
            Move to
            <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m4 6 4 4 4-4" /></svg>
          </Button>
        </div>

        <div className="mt-2.5 hidden items-center justify-between gap-2 @min-[900px]:flex">
          <select aria-label={`Move ${row.company.name}`} value={row.status} onChange={(e) => onMove(e.target.value as Status)} className="chip h-7 cursor-pointer rounded-lg px-2 text-[12px] text-ink-soft">
            {COLUMNS.map((c) => (
              <option key={c.status} value={c.status}>{STATUS_UI[c.status].label}</option>
            ))}
          </select>
          {phone && <a href={`tel:${phone}`} className="px-1 text-[12.5px] font-medium text-brand">Call</a>}
        </div>
        {note && <p className={cx("mt-2 hidden truncate text-[12px] @min-[900px]:block", overdue ? "font-medium text-brand" : "text-muted")}>{note}</p>}
      </div>
    </li>
  );
}

function MoveSheet({ row, onMove, onClose }: { row: Row; onMove: (s: Status) => void; onClose: () => void }) {
  return createPortal(
    <dialog
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      aria-labelledby="move-title"
      className="sheet mx-auto mb-2 mt-auto w-[calc(100vw-1rem)] max-w-[440px] rounded-[22px] bg-sheet p-0 text-ink"
    >
      <form method="dialog" className="p-2.5 pb-[calc(env(safe-area-inset-bottom)+0.625rem)]">
        <div className="flex items-center gap-3 px-2.5 pb-3 pt-2">
          <CompanyAvatar name={row.company.name} />
          <h2 id="move-title" className="min-w-0 truncate text-[15px] font-semibold">Move {row.company.name} to</h2>
        </div>
        {COLUMNS.map(({ status }) => {
          const on = status === row.status;
          return (
            <button key={status} aria-current={on || undefined} onClick={() => !on && onMove(status)} className={cx("flex h-12 w-full items-center gap-3 rounded-xl px-3.5 text-left text-[15px]", on ? "bg-paper font-medium" : "active:bg-paper")}>
              <span aria-hidden className={cx("gloss size-2.5 rounded-full", STATUS_UI[status].gloss)} />
              {STATUS_UI[status].label}
              {on && <svg viewBox="0 0 24 24" className="ml-auto size-[18px] text-brand" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>}
            </button>
          );
        })}
      </form>
    </dialog>,
    document.body,
  );
}
