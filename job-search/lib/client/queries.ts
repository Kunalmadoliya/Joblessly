"use client";

import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import type { Usage } from "@/server/modules/billing/billing.service";
import type { CallbackRow } from "@/server/modules/callbacks/callbacks.service";
import type { MemoryRow } from "@/server/modules/memory/memory.service";
import type { CompanyDetail, InboxRow, JobRow, PipelineRow } from "@/lib/data";
import type { TimedEvent } from "@/server/realtime/events";
import type { EmailDetail, EmailListRow } from "@/server/modules/emails/emails.service";
import type { WritingStyleView } from "@/server/modules/emails/style.service";
import { api } from "./api";
import { keys } from "./keys";
import { runAndWait } from "./runs";
import { INBOX_ACCESS } from "@/lib/gmail-scopes";

export { keys };

export type { Usage } from "@/server/modules/billing/billing.service";
export type GmailStatus = { googleConfigured: boolean; canSend: boolean; canRead: boolean; inboxSyncEnabled: boolean; lastSyncedAt: string | null };
export type CandidateType = "" | "intern" | "fresher" | "experienced";
export type ProfileFields = {
  name: string;
  headline: string;
  resumeText: string;
  targetRoles: string;
  signature: string;
  followUpDays: number;
  phone: string;
  city: string;
  currentRole: string;
  portfolioUrl: string;
  skills: string;
  candidateType: CandidateType;
};
export type ResumeFile = { name: string; size: number; uploadedAt: string };
export type Profile = ProfileFields & { updatedAt: string | null; resumeFile: ResumeFile | null };

const never = () => () => undefined;

/**
 * The app layout fills the cache with what the server already loaded. The server's HTML shows the loading state,
 * because it doesn't know the visitor's clock or time zone. These queries stay "loading" until the page has
 * hydrated, so the two match, and then show the data without asking the server again.
 */
function useAfterHydration<T>(query: UseQueryResult<T>): UseQueryResult<T> {
  const hydrated = useSyncExternalStore(never, () => true, () => false);
  return hydrated ? query : ({ data: undefined, error: null, isPending: true, isLoading: true, isError: false, isSuccess: false, refetch: query.refetch } as UseQueryResult<T>);
}

export const useJobs = () => useAfterHydration(useQuery({ queryKey: keys.jobs, queryFn: () => api<JobRow[]>("/api/jobs") }));
export const usePipeline = () => useAfterHydration(useQuery({ queryKey: keys.pipeline, queryFn: () => api<PipelineRow[]>("/api/pipeline") }));
export const useCompany = (id: string) => useQuery({ queryKey: keys.company(id), queryFn: () => api<CompanyDetail>(`/api/companies/${id}`) });
/** Starts loading a company when the pointer reaches its row, so it is often there by the click. */
export function usePrefetchCompany() {
  const qc = useQueryClient();
  return (id: string) => void qc.prefetchQuery({ queryKey: keys.company(id), queryFn: () => api<CompanyDetail>(`/api/companies/${id}`) });
}
export const useWritingStyle = () => useQuery({ queryKey: keys.style, queryFn: () => api<WritingStyleView>("/api/profile/style") });
export const useUsage = () => useAfterHydration(useQuery({ queryKey: keys.usage, queryFn: () => api<Usage>("/api/usage") }));
export const useFeed = () => useAfterHydration(useQuery({ queryKey: keys.feed, queryFn: () => api<TimedEvent[]>("/api/feed") }));
export const useInbox = (filter: string) => useAfterHydration(useQuery({ queryKey: keys.inbox(filter), queryFn: () => api<InboxRow[]>(`/api/inbox?filter=${filter}`), enabled: INBOX_ACCESS }));
export type { EmailDetail, EmailListRow };
/** Live updates can drop, so a list with an email on its way out also checks by itself. */
export const useEmails = () =>
  useQuery({
    queryKey: keys.emails,
    queryFn: () => api<EmailListRow[]>("/api/emails"),
    refetchInterval: (q) => (q.state.data?.some((e) => e.status === "sending") ? 4_000 : false),
  });
export const useEmail = (id: string) => useQuery({ queryKey: keys.email(id), queryFn: () => api<EmailDetail>(`/api/emails/${id}`) });
export const useGmail = () => useAfterHydration(useQuery({ queryKey: keys.gmail, queryFn: () => api<GmailStatus>("/api/gmail") }));
export const useCallbacks = () => useAfterHydration(useQuery({ queryKey: keys.callbacks, queryFn: () => api<CallbackRow[]>("/api/callbacks") }));

export function useCallbackAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; action: "done" | "dismiss" } | { id: string; action: "snooze"; inMinutes: number }) =>
      api(`/api/callbacks/${id}`, { method: "PATCH", json: body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.callbacks }),
  });
}

export const useProfile = () => useAfterHydration(useQuery({ queryKey: keys.profile, queryFn: () => api<Profile>("/api/profile") }));

const rowKeys = new Map<string, string>();
export const jobRowKey = (id: string) => rowKeys.get(id) ?? id;

export function useSearch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (query: string) => api<{ jobId: string }>("/api/companies/search", { method: "POST", json: { query } }),
    onMutate: async (query) => {
      await qc.cancelQueries({ queryKey: keys.jobs });
      const tempId = `pending-${crypto.randomUUID()}`;
      const row = {
        id: tempId,
        query,
        status: "queued",
        error: null,
        pagesCrawled: 0,
        companyId: null,
        createdAt: new Date().toISOString(),
        role: null,
        phone: null,
        phones: 0,
        emails: 0,
      } as unknown as JobRow;
      qc.setQueryData<JobRow[]>(keys.jobs, (rows) => [row, ...(rows ?? [])]);
      return { tempId };
    },
    onSuccess: ({ jobId }, _query, ctx) => {
      if (!ctx) return;
      rowKeys.set(jobId, ctx.tempId);
      qc.setQueryData<JobRow[]>(keys.jobs, (rows) => rows?.map((r) => (r.id === ctx.tempId ? { ...r, id: jobId } : r)));
    },
    onError: (_err, _query, ctx) => {
      if (ctx) qc.setQueryData<JobRow[]>(keys.jobs, (rows) => rows?.filter((r) => r.id !== ctx.tempId));
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: keys.jobs });
      qc.invalidateQueries({ queryKey: keys.usage });
    },
  });
}

export function useMoveEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: PipelineRow["status"] }) =>
      api(`/api/pipeline/${id}`, { method: "PATCH", json: { status } }),

    onMutate: async ({ id, status }) => {
      await qc.cancelQueries({ queryKey: keys.pipeline });
      const prev = qc.getQueryData<PipelineRow[]>(keys.pipeline);
      qc.setQueryData<PipelineRow[]>(keys.pipeline, (rows) => rows?.map((r) => (r.id === id ? { ...r, status } : r)));
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(keys.pipeline, ctx.prev),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: keys.pipeline });
      qc.invalidateQueries({ queryKey: keys.companies });
    },
  });
}

export function useWebSearch(companyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => runAndWait<{ found: number }>(() => api<{ runId: string }>(`/api/v1/companies/${companyId}/web-search`, { method: "POST" })),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: keys.company(companyId) });
      qc.invalidateQueries({ queryKey: keys.usage });
    },
  });
}

export const useMemories = () => useQuery({ queryKey: keys.memories, queryFn: () => api<MemoryRow[]>("/api/memories") });
