"use client";
import Link from "next/link";
import { motion } from "framer-motion";
import { Mail } from "lucide-react";
import GrayHalftoneField from "@/app/components/caldera/GrayHalftoneField";
import CapsuleButton from "@/app/components/caldera/CapsuleButton";
import { BrandMark } from "@/app/components/Brand";
import { TACTILE_SPRING } from "@/lib/motion";

function LinkedInBrandIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
    </svg>
  );
}

function InstagramBrandIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

function XBrandIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

export default function PublicFooter() {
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
              <a
                href="https://linkedin.com/company/bankverto"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Bankverto on LinkedIn"
                title="Bankverto on LinkedIn"
                className="caldera-footer-disc"
              >
                <LinkedInBrandIcon />
              </a>
            </motion.div>

            <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.96 }} transition={TACTILE_SPRING}>
              <a
                href="https://instagram.com/bankverto"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Bankverto on Instagram"
                title="Bankverto on Instagram"
                className="caldera-footer-disc"
              >
                <InstagramBrandIcon />
              </a>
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
