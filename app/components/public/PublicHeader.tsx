"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Menu, X } from "lucide-react";
import { MECHANICAL_EASE, TACTILE_SPRING } from "@/lib/motion";
import CapsuleButton from "@/app/components/caldera/CapsuleButton";
import { BrandMark } from "@/app/components/Brand";

const PERSONAL_FLOW = ["Upload", "Overview", "Accounts", "Transactions", "Subscriptions", "Upgrade"];
const CA_FLOW = ["Upload", "Clients Overview", "Client Workspace", "Upgrade"];

export default function PublicHeader() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [featuresOpen, setFeaturesOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 80);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setFeaturesOpen(false);
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (e.target instanceof Node && !navRef.current?.contains(e.target)) {
        setFeaturesOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFeaturesOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div
      ref={navRef}
      style={{
        position: "fixed",
        top: 16,
        left: 0,
        right: 0,
        zIndex: 50,
        padding: "0 16px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        pointerEvents: "none",
      }}
    >
      <motion.header
        layout
        transition={TACTILE_SPRING}
        style={{
          pointerEvents: "auto",
          width: "100%",
          maxWidth: scrolled ? 740 : 1328,
          height: 58,
          borderRadius: 9999,
          padding: "6px 8px 6px 20px",
          background: scrolled ? "rgba(247, 246, 243, 0.92)" : "rgba(247, 246, 243, 0.84)",
          border: "var(--border-hairline)",
          boxShadow: "var(--shadow-med)",
          backdropFilter: "blur(12px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <Link href="/" className="brand-lockup" aria-label="Bankverto home">
          <BrandMark />
          {!scrolled && <span className="brand-word">Bankverto</span>}
        </Link>

        {/* Desktop Nav */}
        <nav aria-label="Primary navigation" className="hidden-mobile" style={{ display: "flex", alignItems: "center", gap: 22 }}>
          <button
            type="button"
            onClick={() => setFeaturesOpen((v) => !v)}
            aria-expanded={featuresOpen}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              fontSize: 16,
              fontWeight: 500,
              padding: "6px 4px",
            }}
          >
            <span>Features</span>
            <ChevronDown size={16} style={{ transform: featuresOpen ? "rotate(180deg)" : "none", transition: "transform 0.15s ease" }} />
          </button>

          <Link
            href="/pricing"
            style={{
              fontSize: 16,
              fontWeight: 500,
              borderBottom: pathname === "/pricing" ? "2px solid var(--color-orange)" : "2px solid transparent",
              paddingBottom: 2,
            }}
          >
            Pricing
          </Link>

          <Link
            href="/security"
            style={{
              fontSize: 16,
              fontWeight: 500,
              borderBottom: pathname === "/security" ? "2px solid var(--color-orange)" : "2px solid transparent",
              paddingBottom: 2,
            }}
          >
            Security
          </Link>
        </nav>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Link href="/login" className="hidden-mobile" style={{ fontSize: 15, fontWeight: 600, padding: "8px 10px" }}>
            Log in
          </Link>
          <CapsuleButton href="/signup" variant="primary" className="hidden-mobile">
            Get Started
          </CapsuleButton>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            style={{
              background: "none",
              border: "1.5px dotted var(--color-ink)",
              borderRadius: 800,
              width: 40,
              height: 40,
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
            }}
            className="mobile-menu-trigger"
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </motion.header>

      {/* Features 2-column Dropdown */}
      <AnimatePresence>
        {featuresOpen && (
          <motion.div
            initial={{ opacity: 0, clipPath: "inset(0 0 100% 0 round 40px)" }}
            animate={{ opacity: 1, clipPath: "inset(0 0 0% 0 round 40px)" }}
            exit={{ opacity: 0, clipPath: "inset(0 0 100% 0 round 40px)" }}
            transition={{ duration: 0.24, ease: MECHANICAL_EASE }}
            style={{
              pointerEvents: "auto",
              width: "100%",
              maxWidth: 760,
              marginTop: 10,
              background: "var(--color-panel)",
              borderRadius: 40,
              border: "1.5px dotted var(--color-ink)",
              padding: 28,
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
              gap: 20,
            }}
          >
            <Link
              href="/personal"
              style={{
                padding: 20,
                borderRadius: 28,
                background: "var(--color-canvas)",
                display: "flex",
                flexDirection: "column",
                gap: 12,
              }}
            >
              <span className="caldera-chip-lemon" style={{ alignSelf: "flex-start" }}>
                For Individuals
              </span>
              <strong className="display-font" style={{ fontSize: 28, lineHeight: 1 }}>
                Personal Finance Workspace
              </strong>
              <p style={{ margin: 0, fontSize: 14, color: "var(--color-muted)" }}>
                Full-context plain-English narrations, multi-account cash flow, and 1-click subscription revocation.
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                {PERSONAL_FLOW.map((step) => (
                  <span key={step} className="workspace-pill grey" style={{ background: "var(--color-panel)", color: "var(--color-ink)" }}>
                    {step}
                  </span>
                ))}
              </div>
            </Link>

            <Link
              href="/ca"
              style={{
                padding: 20,
                borderRadius: 28,
                background: "var(--color-canvas)",
                display: "flex",
                flexDirection: "column",
                gap: 12,
              }}
            >
              <span className="caldera-chip-violet" style={{ alignSelf: "flex-start" }}>
                For CAs &amp; Firms
              </span>
              <strong className="display-font" style={{ fontSize: 28, lineHeight: 1 }}>
                CA Workspace
              </strong>
              <p style={{ margin: 0, fontSize: 14, color: "var(--color-muted)" }}>
                12-month Apr–Mar FY coverage strip, split-screen PDF proof, Tally Masters, and 1-click TallyPrime exports.
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                {CA_FLOW.map((step) => (
                  <span key={step} className="workspace-pill grey" style={{ background: "var(--color-panel)", color: "var(--color-ink)" }}>
                    {step}
                  </span>
                ))}
              </div>
            </Link>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          style={{
            pointerEvents: "auto",
            width: "100%",
            maxWidth: 420,
            marginTop: 10,
            background: "var(--color-panel)",
            borderRadius: 28,
            border: "1.5px dotted var(--color-ink)",
            padding: 20,
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          <Link href="/personal" style={{ fontWeight: 600 }}>Personal Finance</Link>
          <Link href="/ca" style={{ fontWeight: 600 }}>CA Workspace</Link>
          <Link href="/pricing" style={{ fontWeight: 600 }}>Pricing</Link>
          <Link href="/security" style={{ fontWeight: 600 }}>Security &amp; DPA</Link>
          <hr className="dotted-rule" />
          <div style={{ display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between" }}>
            <Link href="/login" style={{ fontWeight: 600, padding: "8px 12px" }}>Log in</Link>
            <CapsuleButton href="/signup" variant="primary">Get Started</CapsuleButton>
          </div>
        </div>
      )}
    </div>
  );
}
