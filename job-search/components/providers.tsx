"use client";

import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { createContext, use, useEffect, useState, type ReactNode } from "react";
import { ApiError } from "@/lib/client/api";
import { keys } from "@/lib/client/queries";
import type { TimedEvent } from "@/server/realtime/events";

type CallbackDue = Extract<TimedEvent, { type: "callback.due" }>;
type ToastApi = { toasts: CallbackDue[]; dismiss: (id: string) => void };
const ToastContext = createContext<ToastApi>({ toasts: [], dismiss: () => undefined });
export const useToasts = () => use(ToastContext);

const INVALIDATE: Record<TimedEvent["type"], (e: TimedEvent) => readonly (readonly string[])[]> = {
  "crawl.progress": (e) => [keys.jobs, ...(e.type === "crawl.progress" && e.status === "done" ? [keys.pipeline] : []), ...(e.type === "crawl.progress" && e.companyId ? [keys.company(e.companyId)] : [])],
  "contacts.found": (e) => (e.type === "contacts.found" ? [keys.company(e.companyId)] : []),
  "company.enriched": (e) => (e.type === "company.enriched" ? [keys.company(e.companyId)] : []),
  "email.sent": (e) => [keys.pipeline, keys.usage, keys.emails, ...(e.type === "email.sent" ? [keys.company(e.companyId), keys.email(e.emailId)] : [])],
  "email.failed": () => [keys.usage, ["company"], keys.emails, ["email"]],
  "automation.paused": () => [keys.profile],
  "reply.received": (e) => [keys.pipeline, ["inbox"], ...(e.type === "reply.received" ? [keys.company(e.companyId)] : [])],
  "autopilot.job_ready": () => [["autopilot"]],
  "inbox.synced": () => [["inbox"], keys.gmail],
  "pipeline.changed": () => [keys.pipeline, ["company"]],
  "followup.due": () => [keys.pipeline],
  "callback.due": () => [keys.callbacks, ["company"]],
};

/** Retry once for network or server errors; a 4xx (not found, not allowed) won't change on retry. */
const retryOnce = (failures: number, err: unknown) => failures < 1 && !(err instanceof ApiError && err.status < 500);

function Live({ onCallback }: { onCallback: (e: CallbackDue) => void }) {
  const qc = useQueryClient();
  useEffect(() => {
    const es = new EventSource("/api/events");
    es.onmessage = (msg) => {
      const e = JSON.parse(msg.data) as TimedEvent;
      qc.setQueryData<TimedEvent[]>(keys.feed, (prev) => [e, ...(prev ?? [])].slice(0, 50));
      for (const key of INVALIDATE[e.type](e)) qc.invalidateQueries({ queryKey: key });
      if (e.type === "callback.due") onCallback(e);
    };
    return () => es.close();
  }, [qc, onCallback]);
  return null;
}

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: retryOnce } } }));
  const [toasts, setToasts] = useState<CallbackDue[]>([]);
  const [onCallback] = useState(() => (e: CallbackDue) => {
    setToasts((t) => [e, ...t.filter((x) => x.callbackId !== e.callbackId)].slice(0, 3));
    if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) {
      new Notification(`Call ${e.companyName} again`, { body: e.phone ? `${e.phone}. Attempt ${e.attempt + 1}.` : "Time to try them again.", tag: e.callbackId });
    }
  });
  const [dismiss] = useState(() => (id: string) => setToasts((t) => t.filter((x) => x.callbackId !== id)));

  return (
    <QueryClientProvider client={client}>
      <ToastContext value={{ toasts, dismiss }}>
        <Live onCallback={onCallback} />
        {children}
      </ToastContext>
    </QueryClientProvider>
  );
}
