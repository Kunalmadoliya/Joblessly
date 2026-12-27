const label = (s: string) => s.replace(/[[\]\\]/g, "\\$&");
const host = (url: string) => url.replace(/^mailto:/, "").replace(/^https?:\/\/(www\.)?/, "").split(/[/?#]/)[0];

/** The words in front of an address become the link, unless they are a whole sentence or an address themselves. */
function link(before: string, url: string) {
  const words = before.trim();
  const site = `[${label(host(url))}](<${url}>)`;
  if (!words || /^https?:\/\/\S+$/.test(words)) return site;
  if (words.length > 60 || /https?:\/\/|\]\(</.test(words)) return `${before} ${site}`;
  return `${before.match(/^\s*/)![0]}[${label(words)}](<${url}>)`;
}

const ALONE = /^\[(?:\\.|[^\]\\])*\]\(<[^>]*>\)$/;

/** Turns the plain-text half of an email into Markdown, without letting ordinary punctuation become formatting. */
export function mailToMarkdown(text: string): string {
  const lines = text
    .replace(/\r\n/g, "\n")
    .replace(/\[(?:image|cid):[^\]\n]*\]/gi, "")
    // The invisible padding newsletters put after their preview line.
    .replace(/(?:[\u200B-\u200D\u2060\uFEFF\u034F\u00AD][ \t\u00A0]*){3,}/g, "")
    .replace(/([^\n<>|]*?)[ \t]*(\n?)[ \t]*<((?:https?:\/\/|mailto:)[^\s>]+)>/g, (_, before: string, gap: string, url: string) => (before.trim() ? link(before, url) : before + gap + link("", url)))
    .replace(/([^\n()|<>]*?)[ \t]\((https?:\/\/[^\s)]+)\)/g, (_, before: string, url: string) => link(before, url))
    .split("\n")
    .map((l) => l.trim());

  let out = "";
  lines.forEach((line, i) => {
    if (/^[-=_*~\s]{3,}$/.test(line)) {
      out += "\n\n---\n\n";
      return;
    }
    const next = lines[i + 1] ?? "";
    // A link on a line of its own is a button in the original, so give it room.
    const apart = ALONE.test(line) || (ALONE.test(next) && /^\[[^a-z]/.test(next));
    const seen = line.replace(/\]\(<[^>]*>\)/g, "]").length;
    // Mail programs wrap plain text near column 75. Join those lines, and keep the breaks somebody typed.
    const wrapped = seen >= 60 && !/^([-*•>]|\d+[.)])/.test(next);
    out += line.replace(/^#/, "\\#").replace(/^(\d{3,})([.)])/, "$1\\$2").replace(/^•\s*/, "- ") + (!line || !next ? "\n" : apart ? "\n\n" : wrapped ? "\n" : "  \n");
  });
  return out.replace(/\n{3,}/g, "\n\n").trim();
}
