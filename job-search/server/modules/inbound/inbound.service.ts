import "server-only";
import { HttpError } from "@/lib/api";
import { env, features } from "@/lib/env";
import { keys } from "@/server/cache/keys";
import { incrementWindow } from "@/server/cache/redis-safe";
import { inngest } from "@/server/inngest/client";
import { jobAlertReceived } from "@/server/inngest/events";
import { activeAutopilot } from "@/server/modules/autopilot/autopilot.service";
import { findSettings } from "@/server/modules/autopilot/autopilot.repository";
import { autopilotJobLimit } from "@/server/modules/billing/billing.service";
import { bodyHtml, gmailConfirmation, gmailFilter, inboundAddress, inboundMail, messageKey, newToken, portalOf, secretMatches, tokenFor } from "./inbound-mail";
import { createAlias, deleteInboundEmail, findAlias, findAliasByToken, insertInboundEmail, purgeInboundEmails, updateAlias } from "./inbound.repository";

const HOUR = 3600;
const ALERTS_PER_HOUR = 40;
const MAX_HTML = 600_000;
const KEEP_MS = 2 * 86_400_000;

export async function receiveInbound(body: unknown, auth: { authorization: string | null; key: string | null }): Promise<number> {
  if (!features.inbound()) return 404;
  if (!secretMatches(auth.authorization, auth.key, env().INBOUND_WEBHOOK_SECRET)) return 403;
  const parsed = inboundMail.safeParse(body);
  if (!parsed.success) return 200;
  const mail = parsed.data;

  const token = tokenFor(mail, env().INBOUND_ADDRESS);
  const alias = token ? await findAliasByToken(token) : null;
  if (!alias) return 200;
  const { userId } = alias;

  const confirm = gmailConfirmation(mail);
  if (confirm) {
    await updateAlias(userId, { forwardingCode: confirm.code, forwardingLink: confirm.link });
    return 200;
  }

  const count = await incrementWindow(keys.rateLimit(`inbound:${userId}`, Math.floor(Date.now() / 1000 / HOUR)), HOUR);
  if (count !== null && count > ALERTS_PER_HOUR) return 200;
  await updateAlias(userId, { lastReceivedAt: new Date() });

  const s = await activeAutopilot(userId);
  const portal = s ? portalOf(mail, s.portals) : null;
  const html = bodyHtml(mail);
  if (!s || !portal || !html.trim()) return 200;

  const id = await insertInboundEmail({ userId, portal, messageId: messageKey(mail), html: html.slice(0, MAX_HTML) });
  if (!id) return 200;
  try {
    await inngest.send(jobAlertReceived.create({ userId, gmailMessageId: `fwd-${id}`, portal, inboundId: id }, { id: `alert-${userId}-fwd-${id}` }));
  } catch (err) {
    await deleteInboundEmail(userId, id).catch(() => undefined);
    throw err;
  }
  return 200;
}

export async function getForwarding(userId: string) {
  if (!features.inbound()) return { available: false as const };
  const [alias, settings] = await Promise.all([findAlias(userId), findSettings(userId)]);
  return {
    available: true as const,
    address: alias ? inboundAddress(alias.token, env().INBOUND_ADDRESS) : null,
    filter: gmailFilter(settings?.portals ?? []),
    code: alias?.forwardingCode ?? null,
    link: alias?.forwardingLink ?? null,
    lastReceivedAt: alias?.lastReceivedAt ?? null,
  };
}

export async function ensureForwarding(userId: string) {
  if (!features.inbound()) throw new HttpError(503, "Alert forwarding isn't set up for this app yet.", "inbound_off");
  if ((await autopilotJobLimit(userId)) === 0) throw new HttpError(402, "Job Alert Autopilot is in the Pro and Power plans. Pick one to use it.", "feature_locked");
  if (!(await findAlias(userId))) await createAlias(userId, newToken());
  return getForwarding(userId);
}

export async function purgeOldInboundEmails(now = new Date()) {
  return purgeInboundEmails(new Date(now.getTime() - KEEP_MS));
}
