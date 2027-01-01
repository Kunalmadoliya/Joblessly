import { lookup } from "node:dns/promises";
import net from "node:net";

export const USER_AGENT = "JoblesslyBot/1.0 (+contact discovery for job seekers; respects robots.txt)";
const MAX_BYTES = 1_500_000;
const TIMEOUT_MS = 10_000;

export function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      a >= 224
    );
  }
  const v6 = ip.toLowerCase();
  return v6 === "::1" || v6 === "::" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe80") || v6.startsWith("::ffff:127.") || v6.startsWith("::ffff:10.") || v6.startsWith("::ffff:192.168.");
}

export async function assertPublicHost(hostname: string) {
  if (net.isIP(hostname)) throw new Error("IP addresses are not crawled. Use the company's domain.");
  const addrs = await lookup(hostname, { all: true });
  if (addrs.length === 0 || addrs.some((a) => isPrivateIp(a.address))) {
    throw new Error(`${hostname} does not resolve to a public address.`);
  }
}

export type FetchedPage = { url: string; status: number; html: string };

export const fetchHtml = (url: string) => fetchPage(url, "html", "text/html,application/xhtml+xml");
export const fetchXml = (url: string) => fetchPage(url, "xml", "application/xml,text/xml");

async function fetchPage(url: string, type: "html" | "xml", accept: string, maxRedirects = 4): Promise<FetchedPage | null> {
  let current = new URL(url);
  for (let hop = 0; hop <= maxRedirects; hop++) {
    if (current.protocol !== "http:" && current.protocol !== "https:") return null;
    await assertPublicHost(current.hostname);
    const res = await fetch(current, {
      redirect: "manual",
      headers: { "user-agent": USER_AGENT, accept },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) return null;
      current = new URL(loc, current);
      continue;
    }
    if (!res.ok || !(res.headers.get("content-type") ?? "").includes(type)) return null;
    const html = await readCapped(res);
    return { url: current.toString(), status: res.status, html };
  }
  return null;
}

async function readCapped(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}
