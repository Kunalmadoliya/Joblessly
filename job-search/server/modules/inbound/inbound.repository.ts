import "server-only";
import { and, eq, lt } from "drizzle-orm";
import { db } from "@/lib/db";
import { inboundAliases, inboundEmails, type JobPortal } from "@/lib/db/schema";

export type InboundAlias = typeof inboundAliases.$inferSelect;

export async function findAlias(userId: string): Promise<InboundAlias | null> {
  const [row] = await db.select().from(inboundAliases).where(eq(inboundAliases.userId, userId));
  return row ?? null;
}

export async function findAliasByToken(token: string): Promise<InboundAlias | null> {
  const [row] = await db.select().from(inboundAliases).where(eq(inboundAliases.token, token));
  return row ?? null;
}

export async function createAlias(userId: string, token: string) {
  await db.insert(inboundAliases).values({ userId, token }).onConflictDoNothing();
  return findAlias(userId);
}

export async function updateAlias(userId: string, patch: Partial<Pick<InboundAlias, "forwardingCode" | "forwardingLink" | "lastReceivedAt">>) {
  await db.update(inboundAliases).set(patch).where(eq(inboundAliases.userId, userId));
}

export async function insertInboundEmail(values: { userId: string; portal: JobPortal; messageId: string; html: string }) {
  const [row] = await db.insert(inboundEmails).values(values).onConflictDoNothing().returning({ id: inboundEmails.id });
  return row?.id ?? null;
}

export async function findInboundHtml(userId: string, id: string) {
  const [row] = await db.select({ html: inboundEmails.html }).from(inboundEmails).where(and(eq(inboundEmails.userId, userId), eq(inboundEmails.id, id)));
  return row?.html ?? null;
}

export async function deleteInboundEmail(userId: string, id: string) {
  await db.delete(inboundEmails).where(and(eq(inboundEmails.userId, userId), eq(inboundEmails.id, id)));
}

export async function purgeInboundEmails(before: Date) {
  const rows = await db.delete(inboundEmails).where(lt(inboundEmails.receivedAt, before)).returning({ id: inboundEmails.id });
  return rows.length;
}
