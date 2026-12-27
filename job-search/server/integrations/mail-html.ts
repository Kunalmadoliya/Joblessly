import * as cheerio from "cheerio";

const REMOVE =
  "script, noscript, template, iframe, frame, frameset, object, embed, applet, portal, svg, math, link, meta, base, title, form input, form button, form select, form textarea, input, button, select, textarea, audio, video, source, track, canvas, dialog";
const SAFE_LINK = /^(?:https?:\/\/|mailto:|tel:)/i;
const MAX = 700_000;

// The frame grows to fit its content, so a height taken from the frame would grow forever.
const noViewportHeights = (css: string) => css.replace(/\b\d*\.?\d+[sdl]?vh\b/gi, "auto");
const tiny = (v: string | undefined) => v !== undefined && /^\s*[0-2](?:px)?\s*$/.test(v);

/**
 * The sender's own design, cleaned for showing inside a locked frame, or null when the email is only words.
 * Remote pictures wait in `data-src`: loading one tells the sender that the email was opened.
 */
export function designedHtml(html: string): string | null {
  if (!html) return null;
  const $ = cheerio.load(html);
  if (!$("table").length) return null;

  $(REMOVE).remove();
  $("form").each((_, el) => void $(el).replaceWith($(el).contents()));
  $("*").contents().filter((_, n) => n.type === "comment").remove();

  $("*").each((_, el) => {
    if (el.type !== "tag" && el.type !== "style") return;
    for (const name of Object.keys(el.attribs)) {
      if (/^on|^(?:srcset|srcdoc|action|formaction|ping|poster|autofocus|tabindex|contenteditable|accesskey|target|data-src)$/i.test(name)) delete el.attribs[name];
    }
    if (el.attribs.style) el.attribs.style = noViewportHeights(el.attribs.style);
  });
  $("style").each((_, el) => void $(el).text(noViewportHeights($(el).text())));

  $("[href]").each((_, el) => {
    const href = ($(el).attr("href") ?? "").trim();
    if (SAFE_LINK.test(href)) $(el).attr({ href, rel: "noopener noreferrer nofollow" });
    else $(el).removeAttr("href");
  });

  $("img").each((_, el) => {
    const img = $(el);
    const src = (img.attr("src") ?? "").trim();
    if (tiny(img.attr("width")) || tiny(img.attr("height"))) return void img.remove();
    if (/^data:image\//i.test(src)) return;
    img.removeAttr("src");
    if (/^(?:https?:)?\/\//i.test(src)) img.attr("data-src", src.replace(/^(?:http:)?\/\//i, "https://"));
    else img.remove();
  });

  const styles = $("style").toArray().map((el) => `<style>${$(el).text()}</style>`).join("");
  $("style").remove();
  const out = styles + $.html($("body"));
  return out.length > MAX ? null : out;
}
