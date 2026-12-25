import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";
import { getAuth } from "@/lib/auth";

const ENTRY_PAGES = new Set(["/", "/sign-in", "/sign-up"]);

export function appDestination(params: URLSearchParams): string {
  const next = params.get("next");
  if (next?.startsWith("/app")) return next;
  const plan = params.get("plan");
  if (plan) return `/app/billing?plan=${encodeURIComponent(plan)}`;
  const q = params.get("q");
  if (q) return `/app?q=${encodeURIComponent(q)}`;
  return "/app";
}

async function signedIn(request: NextRequest): Promise<boolean> {
  try {
    const session = await getAuth().api.getSession({ headers: request.headers, query: { disableCookieCache: true } });
    const banned = (session?.user as { banned?: boolean } | undefined)?.banned;
    return Boolean(session && !banned);
  } catch {
    return false;
  }
}

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const hasCookie = Boolean(getSessionCookie(request));

  if (ENTRY_PAGES.has(pathname)) {
    if (hasCookie && (await signedIn(request))) {
      return NextResponse.redirect(new URL(appDestination(searchParams), request.url));
    }
    return NextResponse.next();
  }

  if (!hasCookie) {
    const url = new URL("/sign-in", request.url);
    url.searchParams.set("next", pathname + request.nextUrl.search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/", "/sign-in", "/sign-up", "/app/:path*", "/admin/:path*"] };
