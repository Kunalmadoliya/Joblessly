import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ReactNode } from "react";
import { ImageResponse } from "next/og";
import { LOGOS } from "@/components/landing/logos";
import { BrandMark } from "@/lib/brand-mark";

export const ogSize = { width: 1200, height: 630 };
export const ogAlt = "Joblessly: stop applying, start calling. Find the HR emails and phone numbers companies publish.";

const INK = "#1d1d1d";
const MUTED = "#59656f";
const LINE = "#e2e8ee";
const PAPER = "#f2f5f8";
const BRAND = "#0a72e8";
const BRAND_DEEP = "#075fc4";
const TINT = "#e6f2ff";

const font = (file: string) => readFile(join(process.cwd(), `assets/${file}.ttf`));

function Mark({ name, size }: { name: string; size: number }) {
  const logo = LOGOS.find((l) => l.name === name);
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, width: size, height: size, borderRadius: size * 0.3, background: logo?.color, border: logo?.color === "#ffffff" ? `2px solid ${LINE}` : "none" }}>
      <svg viewBox="0 0 24 24" width={size * 0.6} height={size * 0.6} fill="#ffffff">
        {logo?.paths.map((p) => <path key={p.d} d={p.d} fill={p.fill ?? "#ffffff"} />)}
      </svg>
    </div>
  );
}

const Row = ({ children }: { children: ReactNode }) => (
  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "#ffffff", borderRadius: 18, padding: "0 20px", height: 78, marginTop: 12, fontSize: 25, fontWeight: 500 }}>{children}</div>
);
const Tag = ({ children, quiet }: { children: ReactNode; quiet?: boolean }) => (
  <div style={{ display: "flex", background: quiet ? PAPER : TINT, color: quiet ? MUTED : BRAND_DEEP, borderRadius: 10, padding: "5px 13px", fontSize: 19, fontWeight: 500 }}>{children}</div>
);

/** The landing page's hero, with the app window running off the corner. */
export async function renderOg() {
  const [regular, medium, semibold, hero] = await Promise.all([font("Poppins-Regular"), font("Poppins-Medium"), font("Poppins-SemiBold"), font("InterTight-SemiBold")]);
  return new ImageResponse(
    (
      <div style={{ position: "relative", width: "100%", height: "100%", display: "flex", background: "#ffffff", color: INK, fontFamily: "Poppins" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 640, height: "100%", padding: "56px 0 56px 64px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 36, fontWeight: 600, letterSpacing: "-0.03em" }}>
            <div style={{ display: "flex", width: 48, height: 48 }}>
              <BrandMark size={48} />
            </div>
            Joblessly
          </div>

          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", flexDirection: "column", fontFamily: "Inter Tight", fontSize: 88, fontWeight: 600, letterSpacing: "-0.03em", lineHeight: 1 }}>
              <span>Stop applying.</span>
              <div style={{ display: "flex", alignItems: "center", marginTop: 34 }}>
                Start
                <div style={{ position: "relative", display: "flex", marginLeft: 20, background: BRAND, color: "#ffffff", borderRadius: 18, padding: "8px 20px 16px" }}>
                  <div style={{ position: "absolute", top: -20, left: 118, width: 78, height: 21, border: `7px solid ${BRAND}`, borderBottomWidth: 0, borderTopLeftRadius: 14, borderTopRightRadius: 14 }} />
                  calling.
                </div>
              </div>
            </div>
            <div style={{ display: "flex", marginTop: 30, width: 520, fontSize: 29, lineHeight: 1.4, color: MUTED }}>Find the HR emails and phone numbers companies publish.</div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 22, fontWeight: 500, color: MUTED }}>
            {["Google", "Swiggy", "Meta", "TCS", "Razorpay"].map((n) => <Mark key={n} name={n} size={44} />)}
            <span style={{ marginLeft: 6, whiteSpace: "nowrap" }}>Any company. Free to start.</span>
          </div>
        </div>

        <div style={{ position: "absolute", left: 690, top: 74, width: 640, height: 640, display: "flex", flexDirection: "column", background: "#ffffff", border: `2px solid ${LINE}`, borderRadius: 28, boxShadow: "0 40px 80px -40px rgba(16,32,52,0.4)" }}>
          <div style={{ display: "flex", gap: 10, padding: "20px 24px" }}>
            {["#ff5f57", "#febc2e", "#28c840"].map((c) => <div key={c} style={{ width: 15, height: 15, borderRadius: 99, background: c }} />)}
          </div>
          <div style={{ display: "flex", flexDirection: "column", flex: 1, background: PAPER, padding: "26px 0 0 26px", borderBottomLeftRadius: 26 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: 440, height: 74, background: "#ffffff", borderRadius: 18, padding: "0 11px 0 22px", fontSize: 25 }}>
              meta.com
              <div style={{ display: "flex", background: BRAND, color: "#ffffff", borderRadius: 13, padding: "10px 20px", fontSize: 21, fontWeight: 500 }}>Find contacts</div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 24, width: 440 }}>
              <Mark name="Meta" size={56} />
              <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.25 }}>
                <span style={{ fontSize: 27, fontWeight: 500 }}>Meta</span>
                <span style={{ fontSize: 20, color: MUTED }}>3 contacts found</span>
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", width: 440, marginTop: 10 }}>
              <Row>press@meta.com<Tag>Official</Tag></Row>
              <Row>metacareers.com<Tag>Careers</Tag></Row>
              <Row>jobs@meta.com<Tag quiet>Guessed</Tag></Row>
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...ogSize,
      fonts: [
        { name: "Poppins", data: regular, style: "normal", weight: 400 },
        { name: "Poppins", data: medium, style: "normal", weight: 500 },
        { name: "Poppins", data: semibold, style: "normal", weight: 600 },
        { name: "Inter Tight", data: hero, style: "normal", weight: 600 },
      ],
    },
  );
}
