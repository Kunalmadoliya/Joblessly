import { Worker, type Processor } from "bullmq";
import { maintenanceQueue, QUEUES } from "../lib/queue";
import { newRedisConnection } from "../lib/redis";
import { processCallback } from "./callbacks";
import { processCrawl } from "./crawl";
import { processInbox } from "./inbox";
import { processMaintenance } from "./maintenance";
import { processSend } from "./send";

function start(name: string, processor: Processor, concurrency: number) {
  const w = new Worker(name, processor, { connection: newRedisConnection(), concurrency });
  w.on("failed", (job, err) => console.error(`[${name}] job ${job?.id} failed: ${err.message}`));
  w.on("completed", (job) => console.log(`[${name}] job ${job.id} done`));
  return w;
}

async function main() {
  const workers = [
    start(QUEUES.crawl, processCrawl, 4),

    new Worker(QUEUES.send, processSend, { connection: newRedisConnection(), concurrency: 1, limiter: { max: 20, duration: 60_000 } }),
    start(QUEUES.inbox, processInbox, 2),
    start(QUEUES.maintenance, processMaintenance, 1),
    start(QUEUES.callbacks, processCallback, 4),
  ];

  const m = maintenanceQueue();
  await m.upsertJobScheduler("inbox-fanout", { every: 10 * 60_000 }, { name: "inbox-fanout", data: { task: "inbox-fanout" } });
  await m.upsertJobScheduler("followups", { every: 60 * 60_000 }, { name: "followups", data: { task: "followups" } });
  await m.upsertJobScheduler("recrawl-stale", { pattern: "0 3 * * *", tz: "Asia/Kolkata" }, { name: "recrawl-stale", data: { task: "recrawl-stale" } });

  console.log("Worker running: crawl, send-email, inbox-sync, maintenance, callbacks");
  const stop = async () => {
    await Promise.all(workers.map((w) => w.close()));
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
