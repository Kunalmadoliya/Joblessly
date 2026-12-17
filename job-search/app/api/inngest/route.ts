import { serve } from "inngest/next";
import { inngest } from "@/server/inngest/client";
import { functions } from "@/server/inngest/functions";

// Inngest calls this route to run the background functions.
export const { GET, POST, PUT } = serve({ client: inngest, functions });
