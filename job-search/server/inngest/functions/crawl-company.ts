import { failCrawl, runCrawl } from "@/server/modules/companies/crawl.service";
import { inngest } from "../client";
import { crawlRequested, crawlRequestedData } from "../events";

export const crawlCompany = inngest.createFunction(
  {
    id: "crawl-company",
    triggers: [crawlRequested],
    retries: 2,
    // At most 2 crawls per user at once, and 4 across the whole app.
    concurrency: [{ key: "event.data.userId", limit: 2 }, { limit: 4 }],
    onFailure: async ({ event, error }) => {
      await failCrawl(crawlRequestedData.parse(event.data.event.data), error.message);
    },
  },
  async ({ event, step }) => {
    await step.run("crawl", () => runCrawl(event.data));
  },
);
