import { ImageResponse } from "next/og";
import { BrandMark } from "@/lib/brand-mark";

// Square icons for the web app manifest. Phones need 192 and 512 to offer "Install app".
const SIZES = new Set([192, 512]);

export function generateStaticParams() {
  return [...SIZES].map((s) => ({ size: String(s) }));
}

export async function GET(_req: Request, { params }: RouteContext<"/pwa-icon/[size]">) {
  const size = Number((await params).size);
  if (!SIZES.has(size)) return new Response("Not found", { status: 404 });
  // The mark sits inside the safe zone, so the icon also works when the phone masks it to a circle.
  return new ImageResponse(<BrandMark size={Math.round(size * 0.62)} bg="#ffffff" />, { width: size, height: size });
}
