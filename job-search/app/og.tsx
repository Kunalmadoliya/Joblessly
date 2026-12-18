import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { BrandMark } from "@/lib/brand-mark";

export const ogSize = { width: 1200, height: 630 };
export const ogAlt =
  "Joblessly: find the HR emails and phone numbers companies publish, email them from Gmail and get reminded to call back. Free for freshers and students in India.";

const INK = "#1d1d1d";
const MUTED = "#59656f";
const LINE = "#e2e8ee";
const BRAND = "#0a72e8";
const TINT = "#e6f2ff";

const font = (w: string) => readFile(join(process.cwd(), `assets/Poppins-${w}.ttf`));

/** The share image: the promise on the left, a search result on the right. */
export async function renderOg() {
  const [regular, medium, semibold] = await Promise.all([font("Regular"), font("Medium"), font("SemiBold")]);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "#ffffff",
          backgroundImage: "radial-gradient(circle at 88% 12%, #dcebff 0%, rgba(255,255,255,0) 46%), radial-gradient(circle at 70% 110%, #eef6ff 0%, rgba(255,255,255,0) 40%)",
          color: INK,
          fontFamily: "Poppins",
          padding: "60px 64px",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 560 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 32, fontWeight: 600, letterSpacing: "-0.03em" }}>
            <div style={{ display: "flex", width: 44, height: 44 }}>
              <BrandMark size={44} />
            </div>
            Joblessly
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", flexDirection: "column", fontSize: 76, fontWeight: 600, lineHeight: 1.04, letterSpacing: "-0.04em" }}>
              <span>Stop applying.</span>
              <span>Start calling.</span>
            </div>
            <div style={{ display: "flex", marginTop: 22, fontSize: 27, lineHeight: 1.4, color: MUTED, fontWeight: 400 }}>
              Find HR emails and phone numbers, write to companies from your Gmail, and never miss a call back.
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 22, fontWeight: 500 }}>
            <div style={{ display: "flex", background: BRAND, color: "#ffffff", borderRadius: 999, padding: "10px 24px" }}>Free to start</div>
            <div style={{ display: "flex", color: MUTED, whiteSpace: "nowrap" }}>For freshers and students</div>
          </div>
        </div>

        <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "flex-end" }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              width: 470,
              background: "#ffffff",
              border: `1px solid ${LINE}`,
              borderRadius: 28,
              padding: 26,
              boxShadow: "0 30px 60px -30px rgba(16,32,52,0.35)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", border: `1px solid ${LINE}`, borderRadius: 999, padding: "8px 8px 8px 22px", fontSize: 20 }}>
              <span style={{ color: INK }}>kestrel-logistics.in</span>
              <span style={{ display: "flex", background: BRAND, color: "#ffffff", borderRadius: 999, padding: "8px 18px", fontSize: 17, fontWeight: 500 }}>Find contacts</span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", marginTop: 22 }}>
              <span style={{ fontSize: 24, fontWeight: 600, letterSpacing: "-0.02em" }}>Kestrel Logistics</span>
              <span style={{ fontSize: 17, color: MUTED }}>Found on their contact and careers pages</span>
            </div>

            {[
              { k: "HR phone", v: "+91 98204 xxxxx", tag: "Mobile" },
              { k: "HR email", v: "careers@kestrel-logistics.in", tag: "Verified" },
              { k: "Call back", v: "Tomorrow, 10:00 am", tag: "Reminder" },
            ].map((r) => (
              <div key={r.k} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderTop: `1px solid ${LINE}`, marginTop: 16, paddingTop: 16 }}>
                <div style={{ display: "flex", flexDirection: "column" }}>
                  <span style={{ fontSize: 15, color: MUTED }}>{r.k}</span>
                  <span style={{ fontSize: 20, fontWeight: 500 }}>{r.v}</span>
                </div>
                <span style={{ display: "flex", background: TINT, color: BRAND, borderRadius: 999, padding: "5px 14px", fontSize: 15, fontWeight: 500 }}>{r.tag}</span>
              </div>
            ))}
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
      ],
    },
  );
}
