import { Queue } from "bullmq";
import { redis } from "../redis";

export const QUEUES = {
  crawl: "crawl",
  send: "send-email",
  inbox: "inbox-sync",
  maintenance: "maintenance",
  callbacks: "callbacks",
} as const;

export type CrawlJob = { jobId: string; userId: string; query: string; domain?: string; credit?: string };
export type SendJob = { emailId: string; userId: string; periodKey: string };
export type InboxJob = { userId: string };
export type CallbackJob = { callbackId: string; userId: string };
export type MaintenanceJob = { task: "recrawl-stale" | "followups" | "inbox-fanout" };

const g = globalThis as unknown as { __queues?: Map<string, Queue> };

function queue<T>(name: string): Queue<T> {
  g.__queues ??= new Map();
  let q = g.__queues.get(name);
  if (!q) {
    q = new Queue(name, {
      connection: redis(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 5_000 },
        removeOnComplete: 1000,
        removeOnFail: 5000,
      },
    });
    g.__queues.set(name, q);
  }
  return q as Queue<T>;
}

export const crawlQueue = () => queue<CrawlJob>(QUEUES.crawl);
export const sendQueue = () => queue<SendJob>(QUEUES.send);
export const inboxQueue = () => queue<InboxJob>(QUEUES.inbox);
export const maintenanceQueue = () => queue<MaintenanceJob>(QUEUES.maintenance);
export const callbackQueue = () => queue<CallbackJob>(QUEUES.callbacks);
