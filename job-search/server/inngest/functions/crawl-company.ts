import { NonRetriableError } from "inngest";
import {
  failCrawl,
  findContacts,
  finishCrawl,
  readSite,
  resolveSite,
  saveCompany,
  SiteNotFound,
  summarize,
} from "@/server/modules/companies/crawl.service";
import { inngest } from "../client";
import { cancelOnAccountDeleted, crawlRequested, crawlRequestedData } from "../events";

export const crawlCompany = inngest.createFunction(
  {
    id: "crawl-company",
    triggers: [crawlRequested],
    cancelOn: cancelOnAccountDeleted,
    retries: 2,
    // At most 2 crawls per user at once, and 4 across the whole app.
    concurrency: [{ key: "event.data.userId", limit: 2 }, { limit: 4 }],
    onFailure: async ({ event, error }) => {
      await failCrawl(crawlRequestedData.parse(event.data.event.data), error.message);
    },
  },
  async ({ event, step }) => {
    const data = event.data;

    const site = await step.run("resolve-site", async () => {
      try {
        return await resolveSite(data);
      } catch (err) {
        // Retrying won't find a site that doesn't exist.
        if (err instanceof SiteNotFound) throw new NonRetriableError(err.message, { cause: err });
        throw err;
      }
    });

    const company = await step.run("save-company", () => saveCompany(data, site));

    if (!company.fresh) {
      const result = await step.run("read-site", () => readSite(data, site, company.companyId));
      await step.run("find-contacts", () => findContacts(data, site, company, result.contacts));
      await step.run("summarize", () => summarize(data, site, company, result));
    }

    await step.run("finish", () => finishCrawl(data, company));
  },
);
