import { notFound } from "next/navigation";
import { JobAlerts } from "@/components/job-alerts";
import { INBOX_ACCESS } from "@/lib/gmail-scopes";

export const metadata = { title: "Job Alert Autopilot" };

/** Reading job alerts needs inbox access. */
export default function Page() {
  if (!INBOX_ACCESS) notFound();
  return <JobAlerts />;
}
