import { Inngest } from "inngest";

// One client for the whole app. In development, run the Inngest dev server
// (`npm run inngest:dev`) and set INNGEST_DEV=1. In production, set
// INNGEST_EVENT_KEY and INNGEST_SIGNING_KEY; the SDK reads them from the env.
export const inngest = new Inngest({ id: "joblessly" });
