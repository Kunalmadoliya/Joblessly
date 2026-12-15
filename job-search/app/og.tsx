import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { BrandMark } from "@/lib/brand-mark";

export const ogSize = { width: 1200, height: 630 };
export const ogAlt = "Joblessly: AI took your first job? Stop applying, start calling. For freshers, students, freelancers and career switchers.";

export async function renderOg() {
  const font = await readFile(join(process.cwd(), "assets/Archivo-ExtraBold.ttf"));
  const who = ["Freshers", "Students", "Freelancers", "Career switchers"];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#f3ebdd", color: "#2a1a10", padding: "64px 72px", fontFamily: "Archivo" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 40, letterSpacing: "-0.04em" }}><div style={{ display: "flex", width: 52, height: 52 }}><BrandMark size={52} /></div>Joblessly</div>
          <div style={{ display: "flex", fontSize: 24, background: "#c24e14", color: "#fffaf3", borderRadius: 999, padding: "12px 26px" }}>Free to start</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 120, lineHeight: 0.92, letterSpacing: "-0.055em" }}>AI took your first job?</div>
          <div style={{ display: "flex", fontSize: 44, marginTop: 26, color: "#76604c", letterSpacing: "-0.03em" }}>Stop applying. Start calling.</div>
        </div>
        <div style={{ display: "flex", gap: 14 }}>
          {who.map((w) => (
            <div key={w} style={{ display: "flex", fontSize: 26, color: "#2a1a10", background: "#e8b08a", borderRadius: 999, padding: "8px 22px" }}>
              {w}
            </div>
          ))}
        </div>
      </div>
    ),
    { ...ogSize, fonts: [{ name: "Archivo", data: font, style: "normal", weight: 800 }] },
  );
}
