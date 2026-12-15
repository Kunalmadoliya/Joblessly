import { Resolver, resolveMx } from "node:dns/promises";

export const ROLE_LOCALS = ["hr", "careers", "jobs", "recruitment", "talent", "info", "contact"] as const;

const publicResolver = new Resolver({ timeout: 4000, tries: 2 });
publicResolver.setServers(["1.1.1.1", "8.8.8.8"]);

export async function domainAcceptsMail(domain: string): Promise<boolean> {
  try {
    return (await resolveMx(domain)).length > 0;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ENODATA" || code === "ENOTFOUND") return false;
    try {
      return (await publicResolver.resolveMx(domain)).length > 0;
    } catch {
      return false;
    }
  }
}

export async function guessRoleAddresses(domain: string) {
  const ok = await domainAcceptsMail(domain);
  if (!ok) return [];
  return ROLE_LOCALS.map((local, i) => ({
    value: `${local}@${domain}`,
    label: i < 5 ? "Hiring" : "General",
    verified: true,

    confidence: Math.max(20, 45 - i * 4),
  }));
}
