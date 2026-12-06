import Link from "next/link";
import ActionIcon from "@/app/components/ActionIcon";
import Brand from "./components/Brand";

export default function NotFound() {
  return (
    <main
      style={{
        minHeight: "100dvh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "32px 20px",
        background: "var(--color-canvas)",
      }}
    >
      <section
        style={{
          width: "100%",
          maxWidth: 560,
          background: "var(--color-panel)",
          border: "var(--border-hairline)",
          borderRadius: 24,
          padding: "36px 32px",
          display: "flex",
          flexDirection: "column",
          gap: 20,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <Brand />
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              padding: "4px 12px",
              borderRadius: 9999,
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              background: "rgba(255, 86, 36, 0.12)",
              color: "var(--color-orange)",
            }}
          >
            404 · Page not found
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <h1
            className="display-font"
            style={{
              fontSize: "clamp(32px, 5vw, 44px)",
              lineHeight: 1.05,
              margin: 0,
              color: "var(--color-ink)",
            }}
          >
            We couldn&apos;t find that page.
          </h1>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: "var(--color-muted)" }}>
            The link may have moved or the URL may be typed incorrectly. Jump back to your workspaces or home page below.
          </p>
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", paddingTop: 4 }}>
          <Link className="capsule-btn capsule-primary" href="/workspaces?choose=1">
            Open workspaces <ActionIcon name="external" />
          </Link>
          <Link className="capsule-btn capsule-outline" href="/">
            Home
          </Link>
          <Link className="capsule-btn capsule-outline" href="/pricing">
            Pricing
          </Link>
        </div>
      </section>
    </main>
  );
}
