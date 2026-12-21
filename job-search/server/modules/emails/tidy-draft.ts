// Clean-up applied to every AI email draft, so the rules hold even when the model slips:
// links are full https:// addresses, a row of links becomes one portfolio link,
// and the sign-off keeps the name and phone without links or email addresses.

const SOCIAL = /(^|\.)(linkedin\.com|github\.com|x\.com|twitter\.com|instagram\.com|facebook\.com|leetcode\.com|medium\.com|behance\.net|dribbble\.com)/i;
const TLD = "com|in|me|dev|io|app|co|ai|org|net|tech|xyz|site|page|online|info|so|sh|link|vercel\\.app|netlify\\.app|github\\.io";
// A bare domain (not part of an email address or an existing URL), with an optional path.
const BARE = new RegExp(`(?<![\\w@./:-])((?:[a-z0-9-]+\\.)+(?:${TLD})(?:/[^\\s|,;)]*)?)(?![\\w@-])`, "gi");
const LINK = new RegExp(`(?:https?://[^\\s|,;)]+|(?<![\\w@./:-])(?:[a-z0-9-]+\\.)+(?:${TLD})(?:/[^\\s|,;)]*)?)`, "gi");
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;

// Degrees that look like domains ("B.Tech", "M.Tech", "B.Com"): never links.
const DEGREE = /^(?:b|m)\.?(?:tech|com|sc|e|des|arch|ed|pharm)$/i;

/**
 * Whether a bare match is really a web address. Typed domains end in lowercase
 * ("kunal.me", not "B.Tech"), and degree abbreviations are skipped.
 */
function isDomain(m: string): boolean {
  if (/^https?:\/\//i.test(m)) return true;
  const host = m.split("/")[0].replace(/[.]+$/, "");
  const tld = host.slice(host.lastIndexOf(".") + 1);
  return !/[A-Z]/.test(tld) && !DEGREE.test(host);
}

/** "kunal.me" and "www.kunal.me" become "https://kunal.me" and "https://www.kunal.me". Existing URLs stay as they are. */
export function withHttps(text: string): string {
  return text.replace(BARE, (m) => (isDomain(m) ? `https://${m.replace(/[.]+$/, "")}${m.match(/[.]+$/)?.[0] ?? ""}` : m));
}

const isSocial = (url: string) => SOCIAL.test(url.replace(/^https?:\/\//i, "").split("/")[0]);
const strip = (s: string) => s.trim().replace(/^[-–—•·*]\s*/, "");

/** A line that is nothing but links (and separators like "|" or "·"). */
function onlyLinks(line: string): string[] | null {
  const links = line.match(LINK)?.filter(isDomain);
  if (!links?.length) return null;
  const rest = line.replace(LINK, (m) => (isDomain(m) ? "" : m)).replace(/[|·•,;/\s-]|(portfolio|website|linkedin|github|links?)\s*:?/gi, "");
  return rest.length === 0 ? links : null;
}

export function tidyDraftBody(body: string): string {
  const lines = withHttps(body.replace(/\r\n/g, "\n")).split("\n");
  const signOff = lines.findIndex((l) => /^\s*(best regards|regards|thanks and regards|warm regards|sincerely|best),?\s*$/i.test(l));
  const out: string[] = [];
  let linkShown = false;

  lines.forEach((line, i) => {
    const inSignature = signOff !== -1 && i > signOff;
    if (inSignature) {
      // Name and phone only: the email is already the sender, and the link is in the body.
      const s = strip(line);
      if (s === "" || onlyLinks(s) || (EMAIL.test(s) && s.replace(EMAIL, "").trim() === "")) return;
      out.push(line);
      return;
    }
    const links = onlyLinks(strip(line));
    if (links) {
      if (linkShown) return;
      const pick = links.find((l) => !isSocial(l)) ?? links[0];
      const label = !isSocial(pick) ? "Portfolio" : /linkedin\.com/i.test(pick) ? "LinkedIn" : "Profile";
      out.push(`${label}: ${pick}`);
      linkShown = true;
      return;
    }
    if (line.match(LINK)?.some(isDomain)) linkShown = true;
    out.push(line);
  });

  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
