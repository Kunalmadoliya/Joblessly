import { serve } from "inngest/next";
import { inngest } from "@/server/inngest/client";
import { functions } from "@/server/inngest/functions";

// Each request runs one step. The longest is an AI call (60 s timeout, one retry,
// and possibly a second call to fix bad JSON), so allow up to 5 minutes.
export const maxDuration = 300;

// Inngest calls this route to run the background functions.
export const { GET, POST, PUT } = serve({ client: inngest, functions });
