import { findPhoneNumbersInText, isSupportedCountry, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";

/** Two-letter endings that companies anywhere use, so they say nothing about the country. */
const GENERIC_ENDINGS = new Set("ai io co me tv cc gg fm ly so sh to ws la vc im st gl sc ac nu pw bz ag tk ml ga cf gq am cx".split(" "));

/** acme.in is in India and acme.co.uk in the United Kingdom. acme.com could be anywhere. */
export function countryOfDomain(domain: string | null | undefined): CountryCode | null {
  const ending = domain?.toLowerCase().split(".").at(-1) ?? "";
  if (ending.length !== 2 || GENERIC_ENDINGS.has(ending)) return null;
  const code = ending === "uk" ? "GB" : ending.toUpperCase();
  return isSupportedCountry(code) ? code : null;
}

const parsed = (raw: string, country?: CountryCode) => {
  const p = parsePhoneNumberFromString(raw, country);
  return p?.isValid() ? p : null;
};

const INDIAN_SHAPE = /^\s*0?\d{5}[\s-]\d{5}\s*$/;
const AMERICAN_SHAPE = /^\s*(?:1[\s.-])?(?:\(\d{3}\)\s?|\d{3}[.-])\d{3}[\s.-]\d{4}\s*$/;

export const hasCountryCode = (raw: string) => /^\s*(?:\+|00[1-9])/.test(raw);

/** A number written without its country code. `main` is the country the site is known to be in. */
export function readLocalPhone(raw: string, main: CountryCode | null): string | null {
  const order: CountryCode[] = INDIAN_SHAPE.test(raw) ? ["IN"] : main ? [main] : AMERICAN_SHAPE.test(raw) ? ["US", "IN"] : ["IN", "US"];
  for (const country of order) {
    const p = parsed(raw, country);
    if (p) return p.number;
  }
  return null;
}

export const readFullPhone = (raw: string) => parsed(raw.trim().replace(/^00/, "+"))?.number ?? null;

/** Every phone-like piece of the text, with or without a country code. */
export function phonesInText(text: string, main: CountryCode | null) {
  const found = new Map<number, { raw: string; start: number }>();
  for (const country of new Set<CountryCode>([...(main ? [main] : []), "IN", "US"])) {
    for (const m of findPhoneNumbersInText(text, country)) {
      if (!found.has(m.startsAt)) found.set(m.startsAt, { raw: text.slice(m.startsAt, m.endsAt), start: m.startsAt });
    }
  }
  return [...found.values()];
}

const TOLL_FREE = /^\+1(?:800|833|844|855|866|877|888)/;
/** Toll-free numbers work across the US and Canada, so they have no single country. */
const countryOf = (value: string): CountryCode | undefined => (TOLL_FREE.test(value) ? "US" : parsePhoneNumberFromString(value)?.country);

export function mostCommonCountry(numbers: string[]): CountryCode | null {
  const count = new Map<CountryCode, number>();
  for (const n of numbers) {
    const country = countryOf(n);
    if (country) count.set(country, (count.get(country) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

const nationalPart = (value: string) => String(parsePhoneNumberFromString(value)?.nationalNumber ?? value);

/**
 * The same digits under two country codes are one number that was read wrong once.
 * Keeps the one that fits the company. Older rows read a number with no code as Indian,
 * so another country's code can only have come from the page itself.
 */
export function dropRepeatedPhones<T extends { kind: string; value: string }>(rows: T[], company: { domain?: string | null; about?: string | null }): T[] {
  const groups = new Map<string, T[]>();
  for (const r of rows) if (r.kind === "phone") groups.set(nationalPart(r.value), [...(groups.get(nationalPart(r.value)) ?? []), r]);
  if ([...groups.values()].every((g) => g.length === 1)) return rows;

  const home = countryOfDomain(company.domain);
  const others = mostCommonCountry([...groups.values()].filter((g) => g.length === 1).map((g) => g[0].value));
  const score = (value: string) => {
    const country = countryOf(value);
    return (home && country === home ? 8 : 0) + (others && country === others ? 4 : 0) + (country === "IN" ? (/\bindian?\b/i.test(company.about ?? "") ? 2 : 0) : 1);
  };
  const keep = new Set([...groups.values()].map((g) => g.reduce((best, r) => (score(r.value) > score(best.value) ? r : best))));
  return rows.filter((r) => r.kind !== "phone" || keep.has(r));
}

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });

export function phoneCountry(value: string): string | null {
  if (TOLL_FREE.test(value)) return "US or Canada";
  const country = countryOf(value);
  return country ? (countryNames.of(country) ?? null) : null;
}
