import { z } from "zod";
import { authed, HttpError } from "@/lib/api";
import { fromWeb, saveContacts } from "@/lib/contacts";
import { getCompanyForUser } from "@/lib/data";
import { publish } from "@/lib/queue/events";
import { refund } from "@/lib/billing/quota";
import { spend } from "@/lib/billing/spend";
import { rateLimit } from "@/lib/ratelimit";
import { webLookup, webSearchEnabled } from "@/lib/search/web";

export const maxDuration = 90;

export const POST = authed<{ id: string }>(async ({ user, params }) => {
  const id = z.uuid().parse(params.id);
  if (!webSearchEnabled()) throw new HttpError(503, "Web search needs an OpenAI key on the server. Use the Google searches instead.", "web_search_off");
  const detail = await getCompanyForUser(user.id, id);
  if (!detail) throw new HttpError(404, "That company isn't in your list.");
  await rateLimit(`web:${user.id}`, 15, 3600, "web searches an hour");

  const credit = await spend(user.id, "ai");
  const found = await webLookup(detail.company.name, detail.company.domain).catch(async (err) => {
    await refund(user.id, credit);
    throw err;
  });
  const rows = fromWeb(found.contacts);
  await saveContacts(id, rows);
  await publish(user.id, { type: "contacts.found", companyId: id, phones: rows.filter((r) => r.kind === "phone").length, emails: rows.filter((r) => r.kind === "email").length });
  return { found: rows.length };
});
