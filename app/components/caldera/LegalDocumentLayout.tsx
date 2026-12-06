"use client";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { LEGAL_ENTITY } from "@/lib/legal-business";
import { TACTILE_SPRING } from "@/lib/motion";

export type LegalSection = {
  id: string;
  title: string;
  plainEnglish: string;
  content: React.ReactNode;
};

export default function LegalDocumentLayout({
  title,
  subtitle,
  sections,
}: {
  title: string;
  subtitle: string;
  sections: LegalSection[];
}) {
  const [activeId, setActiveId] = useState(sections[0]?.id ?? "");

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((entry) => entry.isIntersecting);
        if (visible?.target?.id) setActiveId(visible.target.id);
      },
      { rootMargin: "-20% 0px -65% 0px", threshold: 0.05 },
    );
    for (const s of sections) {
      const el = document.getElementById(s.id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [sections]);

  return (
    <div className="caldera-container" style={{ paddingTop: 112, paddingBottom: 80 }}>
      {/* Technical Charcoal Header */}
      <header
        style={{
          background: "var(--color-charcoal)",
          color: "var(--color-paper)",
          borderRadius: 32,
          padding: "40px 44px",
          marginBottom: 24,
        }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 12,
            fontSize: 13,
            fontWeight: 600,
            opacity: 0.85,
            marginBottom: 16,
          }}
        >
          <span>Entity: {LEGAL_ENTITY.company} ({LEGAL_ENTITY.city})</span>
          <span>•</span>
          <span>Policy Version: {LEGAL_ENTITY.policyVersion}</span>
          <span>•</span>
          <span>DPDP Act 2023 Aligned</span>
        </div>
        <h1 className="caldera-section-heading" style={{ color: "var(--color-paper)" }}>
          {title}
        </h1>
        <p style={{ margin: "14px 0 0", fontSize: 18, maxWidth: 760, opacity: 0.9 }}>{subtitle}</p>
      </header>

      <div className="caldera-legal-grid">
        {/* Sticky TOC */}
        <aside
          aria-label="Table of contents"
          className="caldera-panel-cream"
          style={{
            padding: 24,
            borderRadius: 28,
            position: "sticky",
            top: 96,
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--color-muted)", marginBottom: 14 }}>
            Sections
          </div>
          <nav style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {sections.map((section) => {
              const isCurrent = activeId === section.id;
              return (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  onClick={() => setActiveId(section.id)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "6px 8px",
                    fontSize: 14,
                    fontWeight: isCurrent ? 700 : 500,
                    color: "var(--color-ink)",
                  }}
                >
                  <span style={{ width: 10, height: 10, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                    {isCurrent && (
                      <motion.span
                        layoutId="legal-toc-active-dot"
                        transition={TACTILE_SPRING}
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: "50%",
                          background: "var(--color-orange)",
                          display: "block",
                        }}
                      />
                    )}
                  </span>
                  <span>{section.title}</span>
                </a>
              );
            })}
          </nav>
        </aside>

        {/* Cream Reading Panel */}
        <article className="caldera-panel-cream" style={{ padding: "40px 44px" }}>
          {sections.map((section, idx) => (
            <section
              key={section.id}
              id={section.id}
              style={{
                paddingBottom: idx === sections.length - 1 ? 0 : 36,
                marginBottom: idx === sections.length - 1 ? 0 : 36,
                borderBottom: idx === sections.length - 1 ? "none" : "1.5px dotted var(--color-ink)",
                scrollMarginTop: 104,
              }}
            >
              <h2 className="caldera-compact-heading" style={{ marginBottom: 16 }}>
                {section.title}
              </h2>
              <div
                style={{
                  background: "var(--color-label-lemon)",
                  color: "var(--color-ink)",
                  borderRadius: 18,
                  padding: "14px 18px",
                  marginBottom: 18,
                  fontSize: 15,
                  fontWeight: 600,
                }}
              >
                <span style={{ textTransform: "uppercase", fontSize: 11, letterSpacing: "0.06em", display: "block", marginBottom: 4 }}>
                  Plain-English Summary
                </span>
                {section.plainEnglish}
              </div>
              <div style={{ fontSize: 16, lineHeight: 1.65 }}>{section.content}</div>
            </section>
          ))}
        </article>
      </div>
    </div>
  );
}
