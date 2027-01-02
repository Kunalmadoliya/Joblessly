"use client";

import { MutationCache, QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { createContext, use, useEffect, useState, type ReactNode } from "react";
import { ApiError } from "@/lib/client/api";
import { keys } from "@/lib/client/queries";
import { UserContext, type AppUser } from "@/lib/client/user";
import type { TimedEvent } from "@/server/realtime/events";
import { AppToaster, notifyError } from "./notify";

type CallbackDue = Extract<TimedEvent, { type: "callback.due" }>;
type ToastApi = { toasts: CallbackDue[]; dismiss: (id: string) => void };
const ToastContext = createContext<ToastApi>({ toasts: [], dismiss: () => undefined });
export const useToasts = () => use(ToastContext);

const INVALIDATE: Record<TimedEvent["type"], (e: TimedEvent) => readonly (readonly string[])[]> = {
  "crawl.progress": (e) => [keys.jobs, ...(e.type === "crawl.progress" && e.status === "done" ? [keys.pipeline, keys.companies] : []), ...(e.type === "crawl.progress" && e.companyId ? [keys.company(e.companyId)] : [])],
  "contacts.found": (e) => (e.type === "contacts.found" ? [keys.company(e.companyId)] : []),
  "company.enriched": (e) => (e.type === "company.enriched" ? [keys.company(e.companyId)] : []),
  "email.sent": (e) => [keys.pipeline, keys.usage, keys.emails, keys.sent, ...(e.type === "email.sent" ? [keys.company(e.companyId), keys.email(e.emailId)] : [])],
  "email.failed": () => [keys.usage, ["company"], keys.emails, ["email"]],
  "automation.paused": () => [keys.profile],
  "reply.received": (e) => [keys.pipeline, ["inbox"], ...(e.type === "reply.received" ? [keys.company(e.companyId)] : [])],
  "autopilot.job_ready": () => [["autopilot"]],
  "inbox.synced": () => [["inbox"], keys.gmail],
  "pipeline.changed": () => [keys.pipeline, keys.companies, ["company"]],
  "followup.due": () => [keys.pipeline],
  "callback.due": () => [keys.callbacks, ["company"]],
};

/** Every failed action shows a pop-up. Forms and dialogs that show the reason in place opt out with `meta: { inline: true }`. */
const newClient = (seed: Seed) => {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: retryOnce } },
    mutationCache: new MutationCache({ onError: (err, _vars, _result, mutation) => (mutation.meta?.inline ? undefined : notifyError(err)) }),
  });
  for (const [key, data] of seed) client.setQueryData(key, data);
  return client;
};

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

/** What the server loaded with the page, by query key. */
export type Seed = [key: readonly string[], data: unknown][];

export function Providers({ user, seed, children }: { user: AppUser; seed: Seed; children: ReactNode }) {
  const [client] = useState(() => newClient(seed));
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
      <UserContext value={user}>
        <ToastContext value={{ toasts, dismiss }}>
          <Live onCallback={onCallback} />
          {children}
          <AppToaster />
        </ToastContext>
      </UserContext>
    </QueryClientProvider>
  );
}
