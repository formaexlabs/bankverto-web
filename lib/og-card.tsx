import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_CONTENT_TYPE = "image/png";

const mediumFont = readFile(join(process.cwd(), "app/fonts/pp-neue-corp-normal-medium.otf"));
const ultraboldFont = readFile(join(process.cwd(), "app/fonts/pp-neue-corp-normal-ultrabold.otf"));

type OgCardOptions = {
  headlineTop: string;
  headlineBottom: string;
  badgeText: string;
  accentColor: string;
  badgeBg: string;
  badgeColor: string;
};

/**
 * Shared 1200x630 static social / Search thumbnail renderer.
 * Designed with max 3 visual elements centered inside the middle 630x630 square
 * so Google Search 1:1 thumbnail crops stay clean and legible.
 */
export async function renderOgCard({
  headlineTop,
  headlineBottom,
  badgeText,
  accentColor,
  badgeBg,
  badgeColor,
}: OgCardOptions): Promise<ImageResponse> {
  const [textFont, headingFont] = await Promise.all([mediumFont, ultraboldFont]);

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#e2e2df",
        padding: "28px",
        fontFamily: "Neue Corp",
      }}
    >
      <div
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#f7f6f2",
          borderRadius: "28px",
          border: "2px solid rgba(7, 6, 7, 0.10)",
          overflow: "hidden",
          padding: "56px 64px 44px",
        }}
      >
        {/* Clean flush top accent bar clipped to card border radius */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: "14px",
            backgroundColor: accentColor,
          }}
        />

        {/* Safe middle 630px column for 1:1 Search crops */}
        <div
          style={{
            width: "580px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
            gap: "30px",
          }}
        >
          {/* Element 1: Brand mark + wordmark */}
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <svg width="58" height="58" viewBox="0 0 36 36" fill="none" aria-hidden="true">
              <path d="M4 5h16l11 11-11 11h-9l11-11-5-5H4V5Z" fill="#070607" />
              <path d="M32 31H16L5 20l11-11h9L14 20l5 5h13v6Z" fill={accentColor} />
            </svg>
            <div
              style={{
                display: "flex",
                fontSize: "48px",
                fontWeight: 700,
                color: "#070607",
                letterSpacing: "-0.02em",
                lineHeight: 1,
              }}
            >
              Bankverto
            </div>
          </div>

          {/* Element 2: Short bold headline (3-5 words) */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              fontSize: "76px",
              fontWeight: 700,
              color: "#070607",
              lineHeight: 1.02,
              letterSpacing: "-0.03em",
            }}
          >
            <div style={{ display: "flex" }}>{headlineTop}</div>
            <div style={{ display: "flex" }}>{headlineBottom}</div>
          </div>

          {/* Element 3: Compact subtitle pill */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: "14px 30px",
              borderRadius: "999px",
              backgroundColor: badgeBg,
              color: badgeColor,
              fontSize: "28px",
              fontWeight: 500,
              letterSpacing: "-0.01em",
            }}
          >
            {badgeText}
          </div>
        </div>
      </div>
    </div>,
    {
      ...OG_SIZE,
      fonts: [
        { name: "Neue Corp", data: textFont, weight: 500, style: "normal" },
        { name: "Neue Corp", data: headingFont, weight: 700, style: "normal" },
      ],
    },
  );
}
