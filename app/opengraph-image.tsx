import {ImageResponse} from "next/og";
import {readFile} from "node:fs/promises";
import {join} from "node:path";

const medium=readFile(join(process.cwd(),"app/fonts/pp-neue-corp-normal-medium.otf"));
const ultrabold=readFile(join(process.cwd(),"app/fonts/pp-neue-corp-normal-ultrabold.otf"));

export const alt = "Bankverto — AI Bank Statement Converter to Excel, CSV & TallyPrime";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Static, branded share preview. No user records, ratings or paid promises. */
export default async function Image() {
  const [textFont, headingFont] = await Promise.all([medium, ultrabold]);
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        fontFamily: "Neue Corp",
        fontWeight: 500,
        justifyContent: "space-between",
        padding: "64px 76px",
        backgroundColor: "#070607",
        color: "#f5f4f0",
        borderTop: "14px solid #ff4a00",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <svg width="64" height="64" viewBox="0 0 36 36" fill="none" aria-hidden="true">
            <path d="M4 5h16l11 11-11 11h-9l11-11-5-5H4V5Z" fill="#f5f4f0" />
            <path d="M32 31H16L5 20l11-11h9L14 20l5 5h13v6Z" fill="#ff4a00" />
          </svg>
          <div style={{ display: "flex", fontSize: 44, fontWeight: 700, letterSpacing: "-0.02em" }}>Bankverto</div>
        </div>
        <div
          style={{
            display: "flex",
            padding: "10px 22px",
            borderRadius: 999,
            backgroundColor: "#ff4a00",
            color: "#ffffff",
            fontSize: 20,
            fontWeight: 700,
          }}
        >
          Verified Math · Zero Raw Files Kept
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ display: "flex", fontSize: 64, lineHeight: 1.04, fontWeight: 700, letterSpacing: "-0.03em" }}>
          Bank Statements → Clean Books &amp; TallyPrime
        </div>
        <div style={{ display: "flex", fontSize: 26, color: "#c9c7c0" }}>
          PDF · Scanned Images · CSV · Excel · OFX · XML · MT940
        </div>
      </div>

      <div style={{ display: "flex", gap: 16 }}>
        <div
          style={{
            display: "flex",
            padding: "12px 24px",
            borderRadius: 16,
            backgroundColor: "#1a191a",
            border: "1px solid #343234",
            fontSize: 22,
            color: "#f5f4f0",
          }}
        >
          Personal Finance &amp; Subscriptions
        </div>
        <div
          style={{
            display: "flex",
            padding: "12px 24px",
            borderRadius: 16,
            backgroundColor: "#6040f0",
            fontSize: 22,
            color: "#ffffff",
            fontWeight: 700,
          }}
        >
          CA Practice &amp; TallyPrime XML
        </div>
      </div>
    </div>,
    {
      ...size,
      fonts: [
        { name: "Neue Corp", data: textFont, weight: 500, style: "normal" },
        { name: "Neue Corp", data: headingFont, weight: 700, style: "normal" },
      ],
    },
  );
}
