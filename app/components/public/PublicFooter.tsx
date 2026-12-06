"use client";
import Link from "next/link";
import { motion } from "framer-motion";
import { Mail, ShieldCheck, Globe, FileText } from "lucide-react";
import GrayHalftoneField from "@/app/components/caldera/GrayHalftoneField";
import CapsuleButton from "@/app/components/caldera/CapsuleButton";
import { BrandMark } from "@/app/components/Brand";
import { TACTILE_SPRING } from "@/lib/motion";

const DISCS = [
  { href: "mailto:support@bankverto.com", label: "Support Email", Icon: Mail },
  { href: "https://x.com/bankverto", label: "Bankverto on X", Icon: Globe },
  { href: "/security", label: "Security & CA DPA", Icon: ShieldCheck },
  { href: "/privacy", label: "DPDP Privacy Policy", Icon: FileText },
];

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
            Clean books from raw statements. Zero spreadsheets.
          </h2>

          <div>
            <CapsuleButton href="/signup" variant="primary">
              Create Free Account
            </CapsuleButton>
          </div>
        </section>

        {/* Right: 4 Signal Orange Discs + Cream 3-Column Utility Card */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="caldera-footer-discs">
            {DISCS.map(({ href, label, Icon }) => {
              const isExternal = href.startsWith("https://") || href.startsWith("http://");
              const isMailto = href.startsWith("mailto:");
              return (
                <motion.div
                  key={label}
                  whileHover={{ scale: 1.08, rotate: -4 }}
                  whileTap={{ scale: 0.94 }}
                  transition={TACTILE_SPRING}
                >
                  {isExternal || isMailto ? (
                    <a
                      href={href}
                      aria-label={label}
                      className="caldera-footer-disc"
                      {...(isExternal ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                    >
                      <Icon size={26} strokeWidth={1.75} aria-hidden="true" />
                    </a>
                  ) : (
                    <Link
                      href={href}
                      aria-label={label}
                      className="caldera-footer-disc"
                    >
                      <Icon size={26} strokeWidth={1.75} aria-hidden="true" />
                    </Link>
                  )}
                </motion.div>
              );
            })}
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
                <span style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", color: "var(--color-muted)" }}>
                  Product
                </span>
                <Link href="/personal">Personal Finance</Link>
                <Link href="/ca">CA Workspace</Link>
                <Link href="/pricing">Pricing</Link>
              </nav>

              <nav aria-label="Trust and legal links" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", color: "var(--color-muted)" }}>
                  Trust &amp; Legal
                </span>
                <Link href="/privacy">Privacy Policy</Link>
                <Link href="/terms">Terms of Service</Link>
                <Link href="/security">Security &amp; Data</Link>
              </nav>

              <nav aria-label="Account links" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", color: "var(--color-muted)" }}>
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
