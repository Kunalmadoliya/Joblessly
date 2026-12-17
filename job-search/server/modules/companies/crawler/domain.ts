import { fetchHtml } from "./safe-fetch";

export function normalizeDomain(input: string): string | null {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed.includes(".") || /\s/.test(trimmed)) return null;
  try {
    const url = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    const host = url.hostname.replace(/^www\./, "");
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) ? host : null;
  } catch {
    return null;
  }
}

function slugify(name: string) {
  return name
    .toLowerCase()
    .replace(/\b(pvt|private|ltd|limited|inc|llp|technologies|technology|solutions|software|services|india)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}

export async function resolveDomain(query: string, aiGuess?: string | null): Promise<{ domain: string; homepage: string } | null> {
  const direct = normalizeDomain(query);
  if (direct) {
    for (const url of [`https://${direct}`, `https://www.${direct}`]) {
      const page = await fetchHtml(url).catch(() => null);
      if (page) return { domain: new URL(page.url).hostname.replace(/^www\./, ""), homepage: page.url };
    }
    return { domain: direct, homepage: `https://${direct}` };
  }
  const slug = slugify(query);
  const first = slugify(query.trim().split(/\s+/)[0] ?? "");
  const tlds = ["com", "in", "co.in", "org", "io", "co"];
  const candidates = [
    ...(aiGuess ? [normalizeDomain(aiGuess)].filter((d): d is string => !!d) : []),
    ...(slug ? tlds.map((t) => `${slug}.${t}`) : []),
    ...(first && first !== slug && first.length >= 3 ? tlds.map((t) => `${first}.${t}`) : []),
  ];
  const nameToken = query.toLowerCase().split(/\s+/)[0]?.replace(/[^a-z0-9]/g, "") ?? "";
  let fallback: { domain: string; homepage: string } | null = null;

  for (const domain of [...new Set(candidates)]) {
    try {
      const page = await fetchHtml(`https://${domain}`);
      if (!page) continue;
      const finalHost = new URL(page.url).hostname.replace(/^www\./, "");
      const hit = { domain: finalHost, homepage: page.url };

      const host = finalHost.replace(/[^a-z0-9]/g, "");
      const hostMatches = !slug || host.includes(slug.slice(0, 8)) || (first.length >= 3 && host.includes(first));
      const html = page.html.toLowerCase();
      const pageMentions = !nameToken || html.includes(nameToken);

      const viaFirstWordOnly = first !== slug && !host.includes(slug.slice(0, 8)) && !(aiGuess && domain === normalizeDomain(aiGuess));
      if (viaFirstWordOnly && !html.includes(query.trim().toLowerCase())) continue;
      if (hostMatches && pageMentions) return hit;
      if (pageMentions) fallback ??= hit;
    } catch {

    }
  }
  return fallback;
}
