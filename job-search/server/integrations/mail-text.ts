import * as cheerio from "cheerio";

type Dom = ReturnType<cheerio.CheerioAPI["root"]>[0]["children"][number];

// How many line breaks go around each element.
const BREAKS: Record<string, number> = {
  p: 2, h1: 2, h2: 2, h3: 2, h4: 2, h5: 2, h6: 2, ul: 2, ol: 2, table: 2, blockquote: 2, pre: 2, hr: 2, section: 2, article: 2,
  div: 1, tr: 1, li: 1, dt: 1, dd: 1, header: 1, footer: 1, center: 1, address: 1,
};
const HIDDEN = /display\s*:\s*none|mso-hide\s*:\s*all/i;
const BLOCK = /display\s*:\s*block/i;
/** Lines this long read as paragraphs, and need a gap before the next one. */
const LONG = 60;

/** The words of an HTML email, with a line break wherever the design starts a new line. */
export function htmlToText(html: string): string {
  const $ = cheerio.load(html);
  $("script, style, head, title, template, noscript, [hidden]").remove();

  // Words, and numbers that ask for that many line breaks.
  const out: (string | number)[] = [];
  const walk = (node: Dom, pre: boolean) => {
    if (node.type === "text") {
      out.push(pre ? node.data : node.data.replace(/[\s\u00a0]+/g, " "));
      return;
    }
    if (node.type !== "tag") return;
    const { name, attribs } = node;
    const style = attribs.style ?? "";
    if (HIDDEN.test(style)) return;
    if (name === "br") return void out.push(-1);
    const gap = BREAKS[name] ?? (BLOCK.test(style) ? 1 : 0);
    const start = out.length;
    if (gap) out.push(gap);
    // Cells and links sit apart on screen without a space in the code.
    else if (name === "td" || name === "th" || name === "a") out.push(" ");
    if (name === "li") out.push("- ");
    if (name === "hr") out.push("---");
    for (const child of node.children) walk(child, pre || name === "pre");
    if (name === "a") linkFirstLine(start, attribs.href ?? "");
    if (gap) out.push(gap);
    else if (name === "td" || name === "th") out.push(" ");
  };
  /** A link can wrap a whole card, so its address goes after the first line: usually the title. */
  const linkFirstLine = (start: number, href: string) => {
    if (!/^https?:/i.test(href)) return;
    const first = out.findIndex((t, i) => i >= start && typeof t === "string" && t.trim() !== "");
    if (first < 0) return;
    let end = first;
    while (end < out.length && typeof out[end] === "string") end++;
    if (out.slice(first, end).join("").trim() === href) return;
    out.splice(end, 0, ` (${href.trim().replace(/\s/g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29")})`);
  };
  for (const node of $.root()[0].children) walk(node, false);

  let text = "";
  let gap = 0;
  let brs = 0;
  let space = false;
  for (const t of out) {
    if (typeof t === "number") {
      if (t < 0) brs++;
      else gap = Math.max(gap, t);
      continue;
    }
    if (!t.trim()) {
      space = true;
      continue;
    }
    const lines = Math.min(2, Math.max(gap, brs));
    if (text && lines) text += "\n".repeat(lines) + t.trimStart();
    else text += (text && (space || /^\s/.test(t)) && !/\s$/.test(text) ? " " : "") + t.trimStart();
    gap = brs = 0;
    space = false;
  }
  const lines = text.split("\n").map((l) => l.trimEnd()).filter((l) => l.trim() !== "-");
  return lines.map((l, i) => (l.length >= LONG && lines[i + 1] ? `${l}\n` : l)).join("\n");
}

const bare = (line: string) => line.replace(/ \(https?:[^)]*\)/g, "").replace(/^- /, "").trim();

/** Some senders build the plain half by deleting the tags, which glues the end of each line to the start of the next. */
export function isGlued(plain: string, fromHtml: string): boolean {
  const lines = fromHtml.split("\n").map(bare).filter(Boolean);
  let glued = 0;
  for (let i = 0; i + 1 < lines.length && glued < 2; i++) {
    const seam = lines[i].split(/\s+/).at(-1)! + lines[i + 1].split(/\s+/)[0];
    if (seam.length >= 5 && plain.includes(seam)) glued++;
  }
  return glued >= 2;
}

/** The plain half when it reads well, otherwise the words of the HTML half. */
export function readableText(plain: string, html: string): string {
  if (!html) return plain;
  const text = htmlToText(html);
  return !plain.trim() || (text && isGlued(plain, text)) ? text : plain;
}
