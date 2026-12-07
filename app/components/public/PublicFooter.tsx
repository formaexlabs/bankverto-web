"use client";
import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUp, Link2, Check, Mail } from "lucide-react";
import GrayHalftoneField from "@/app/components/caldera/GrayHalftoneField";
import CapsuleButton from "@/app/components/caldera/CapsuleButton";
import { BrandMark } from "@/app/components/Brand";
import { TACTILE_SPRING } from "@/lib/motion";

function XBrandIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

export default function PublicFooter() {
  const [copiedUrl, setCopiedUrl] = useState(false);

  function copyLink() {
    const url = typeof window !== "undefined" ? window.location.href : "https://bankverto.com";
    navigator.clipboard?.writeText(url).then(() => {
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    }).catch(() => undefined);
  }

  return (
    <footer style={{ position: "relative", overflow: "hidden", paddingTop: 72, paddingBottom: 48 }}>
      <GrayHalftoneField />
      <div className="caldera-container caldera-footer-grid">
        {/* Left: Near-Black Closing Statement Card */}
        <section
          className="caldera-panel-ink"
          style={{
            padding: 40,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            gap: 32,
            minHeight: 285,
          }}
        >
          <div className="brand-lockup" style={{ color: "var(--color-paper)" }}>
            <BrandMark />
            <span className="brand-word">Bankverto</span>
          </div>

          <h2 className="caldera-compact-heading" style={{ color: "var(--color-paper)", maxWidth: 460 }}>
            Clean books from raw statements without manual spreadsheets
          </h2>

          <div>
            <CapsuleButton href="/signup" variant="primary">
              Create Free Account
            </CapsuleButton>
          </div>
        </section>

        {/* Right: 4 Evenly Spaced Utility Discs + Cream 3-Column Utility Card */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="caldera-footer-discs">
            <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.96 }} transition={TACTILE_SPRING}>
              <button
                type="button"
                aria-label="Back to top"
                title="Back to top"
                className="caldera-footer-disc"
                style={{ border: "none", cursor: "pointer" }}
                onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              >
                <ArrowUp size={22} strokeWidth={1.85} aria-hidden="true" />
              </button>
            </motion.div>

            <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.96 }} transition={TACTILE_SPRING}>
              <button
                type="button"
                aria-label={copiedUrl ? "Page link copied" : "Copy page link"}
                title={copiedUrl ? "Copied!" : "Copy page link"}
                className="caldera-footer-disc"
                style={{ border: "none", cursor: "pointer" }}
                onClick={copyLink}
              >
                {copiedUrl ? <Check size={22} strokeWidth={2} aria-hidden="true" /> : <Link2 size={22} strokeWidth={1.85} aria-hidden="true" />}
              </button>
            </motion.div>

            <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.96 }} transition={TACTILE_SPRING}>
              <a
                href="https://x.com/bankverto"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Bankverto on X"
                title="Bankverto on X"
                className="caldera-footer-disc"
              >
                <XBrandIcon />
              </a>
            </motion.div>

            <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.96 }} transition={TACTILE_SPRING}>
              <a
                href="mailto:support@bankverto.com"
                aria-label="Email support"
                title="Email support"
                className="caldera-footer-disc"
              >
                <Mail size={22} strokeWidth={1.85} aria-hidden="true" />
              </a>
            </motion.div>
          </div>

          <div
            className="caldera-panel-cream"
            style={{
              padding: "32px 36px",
              flex: 1,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: 24,
            }}
          >
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                gap: 16,
              }}
            >
              <nav aria-label="Product links" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--color-muted)" }}>
                  Product
                </span>
                <Link href="/personal">Personal Finance</Link>
                <Link href="/ca">CA Workspace</Link>
                <Link href="/pricing">Pricing</Link>
              </nav>

              <nav aria-label="Trust and legal links" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--color-muted)" }}>
                  Trust &amp; Legal
                </span>
                <Link href="/privacy">Privacy Policy</Link>
                <Link href="/terms">Terms of Service</Link>
                <Link href="/security">Security &amp; Data</Link>
              </nav>

              <nav aria-label="Account links" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--color-muted)" }}>
                  Account
                </span>
                <Link href="/login">Log In</Link>
                <Link href="/signup">Sign Up</Link>
                <a href="mailto:support@bankverto.com">Contact Support</a>
              </nav>
            </div>

            <div>
              <hr className="dotted-rule" style={{ marginBottom: 16 }} />
              <div style={{ fontSize: 13, color: "var(--color-muted)" }}>
                © 2026 Formaexlabs. All rights reserved. • Mumbai, India • DPDP Act 2023 Compliant
              </div>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
