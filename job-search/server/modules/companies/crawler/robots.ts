import { USER_AGENT } from "./safe-fetch";

const OUR_AGENT = "joblesslybot";

/** Fetch robots.txt and return a check for whether a path may be crawled. A missing file allows everything. */
export async function loadRobots(origin: string): Promise<(path: string) => boolean> {
  let text = "";
  try {
    const res = await fetch(`${origin}/robots.txt`, {
      headers: { "user-agent": USER_AGENT },
      signal: AbortSignal.timeout(6_000),
      redirect: "error",
    });
    if (res.ok) text = (await res.text()).slice(0, 200_000);
  } catch {
    return () => true;
  }
  return parseRobots(text);
}

/**
 * Pure robots.txt parser. Applies the rules for "*" and for our own agent;
 * the longest matching prefix wins, as in the robots.txt standard.
 */
export function parseRobots(text: string): (path: string) => boolean {
  const rules: { allow: boolean; path: string }[] = [];
  let applies = false;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === "user-agent") {
      const ua = value.toLowerCase();
      const match = ua === "*" || ua.includes(OUR_AGENT);
      applies = lastWasAgent ? applies || match : match;
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!applies || !value) continue;
    if (key === "disallow") rules.push({ allow: false, path: value });
    if (key === "allow") rules.push({ allow: true, path: value });
  }
  return (path: string) => {
    let best: { allow: boolean; path: string } | undefined;
    for (const r of rules) {
      const prefix = r.path.replace(/\*.*$/, "").replace(/\$$/, "");
      if (path.startsWith(prefix) && (!best || prefix.length > best.path.length)) best = { ...r, path: prefix };
    }
    return best ? best.allow : true;
  };
}
