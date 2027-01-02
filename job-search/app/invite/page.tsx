import Image from "next/image";
import { CtaButton, LandingShell } from "@/components/landing/shell";
import { INVITE_IMAGE, pageMeta } from "@/lib/page-meta";
import { SITE } from "@/lib/site";

const description = "Find the HR emails and phone numbers companies publish, then email them from your own Gmail. Free to start.";

export const metadata = {
  ...pageMeta({ path: SITE.invitePath, title: "You're invited to Joblessly", description, image: INVITE_IMAGE }),
  // For friends with the link. Search engines should show the home page.
  robots: { index: false, follow: true },
};

export default function InvitePage() {
  return (
    <LandingShell jsonLd={{ "@context": "https://schema.org", "@type": "WebPage", name: "You're invited to Joblessly", url: `${SITE.url}${SITE.invitePath}` }}>
      <section className="mx-auto max-w-[760px] px-5 pt-12 text-center md:pt-16">
        <h1 className="hero-type text-[clamp(2.2rem,5.4vw,3.5rem)]">You&rsquo;re invited to Joblessly</h1>
        <p className="mx-auto mt-4 max-w-[46ch] text-balance text-[18px] text-muted">{description}</p>
        <div className="mt-8 flex justify-center"><CtaButton href="/sign-up">Start free</CtaButton></div>
        <Image src={INVITE_IMAGE.url} alt="" width={INVITE_IMAGE.width} height={INVITE_IMAGE.height} priority sizes="(min-width: 800px) 720px, 100vw" className="mt-12 h-auto w-full rounded-[22px] border border-line" />
      </section>
    </LandingShell>
  );
}
