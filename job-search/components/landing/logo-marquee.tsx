import Link from "next/link";
import { LOGOS } from "./logos";
import { CompanyMark } from "./mini-board";

/** A line of companies. Picking one signs the visitor in, then opens the app with that company in the search bar. */
export function LogoMarquee() {
  return (
    <div className="ld-marquee">
      <div className="ld-marquee-track">
        {/* The second list only fills the loop, so it is kept from keyboards and screen readers. */}
        {[false, true].map((copy) => (
          <ul key={String(copy)} className="ld-marquee-list" aria-hidden={copy || undefined}>
            {LOGOS.map((l) => (
              <li key={l.name}>
                <Link href={`/sign-in?q=${l.domain}`} prefetch={false} rel="nofollow" tabIndex={copy ? -1 : undefined} aria-label={`Find contacts at ${l.name}`} className="ld-logo">
                  <span aria-hidden className="ld-logo-tip">Find contacts</span>
                  <CompanyMark name={l.name} className="ld-logo-mark" />
                  {l.name}
                </Link>
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}
