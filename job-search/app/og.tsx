import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const ogSize = { width: 1200, height: 630 };
export const ogAlt = "Joblessly: stop applying, start calling. For freshers, students, freelancers and career switchers.";

export async function renderOg() {
  const font = await readFile(join(process.cwd(), "assets/Archivo-ExtraBold.ttf"));
  const who = ["Freshers", "Students", "Freelancers", "Career switchers"];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#000", color: "#fff", padding: "64px 72px", fontFamily: "Archivo" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontSize: 40, letterSpacing: "-0.04em" }}>Joblessly</div>
          <div style={{ display: "flex", fontSize: 24, border: "2px solid #fff", borderRadius: 999, padding: "10px 24px" }}>Free to start</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 128, lineHeight: 0.9, letterSpacing: "-0.055em" }}>
          <div>Stop applying.</div>
          <div style={{ color: "#000", background: "#fff", padding: "0 18px", marginLeft: -18, marginTop: 10, alignSelf: "flex-start" }}>Start calling.</div>
        </div>
        <div style={{ display: "flex", gap: 14 }}>
          {who.map((w) => (
            <div key={w} style={{ display: "flex", fontSize: 26, color: "#bdbdbd", border: "2px solid #333", borderRadius: 999, padding: "8px 22px" }}>
              {w}
            </div>
          ))}
        </div>
      </div>
    ),
    { ...ogSize, fonts: [{ name: "Archivo", data: font, style: "normal", weight: 800 }] },
  );
}
