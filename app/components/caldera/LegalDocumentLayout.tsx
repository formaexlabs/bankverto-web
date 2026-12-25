"use client";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { LEGAL_ENTITY } from "@/lib/legal-business";
import { SPRING_MICRO } from "@/lib/motion";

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
    <div className="caldera-container legal-shell">
      {/* Technical Charcoal Header */}
      <header className="legal-header">
        <div className="legal-meta">
          <span>Entity: {LEGAL_ENTITY.company} ({LEGAL_ENTITY.city})</span>
          <span aria-hidden="true">•</span>
          <span>Policy Version: {LEGAL_ENTITY.policyVersion}</span>
          <span aria-hidden="true">•</span>
          <span>DPDP Act 2023 Aligned</span>
        </div>
        <h1 className="caldera-section-heading legal-title">{title}</h1>
        <p className="legal-subtitle">{subtitle}</p>
      </header>

      <div className="caldera-legal-grid">
        {/* Sticky TOC (opaque panel to preserve single blurred layer per view) */}
        <aside aria-label="Table of contents" className="caldera-panel-cream legal-toc">
          <div className="legal-toc-label">Sections</div>
          <nav className="legal-toc-nav">
            {sections.map((section) => {
              const isCurrent = activeId === section.id;
              return (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  onClick={() => setActiveId(section.id)}
                  className={`legal-toc-link${isCurrent ? " is-active" : ""}`}
                >
                  <span className="legal-toc-dot-slot">
                    {isCurrent && (
                      <motion.span
                        layoutId="legal-toc-active-dot"
                        transition={SPRING_MICRO}
                        className="legal-toc-dot"
                      />
                    )}
                  </span>
                  <span>{section.title}</span>
                </a>
              );
            })}
          </nav>
        </aside>

        {/* Reading Panel */}
        <article className="caldera-panel-cream legal-article">
          {sections.map((section) => (
            <section key={section.id} id={section.id} className="legal-section">
              <h2 className="caldera-compact-heading legal-section-title">
                {section.title}
              </h2>
              <div className="legal-summary">
                <span className="legal-summary-label">Plain-English Summary</span>
                {section.plainEnglish}
              </div>
              <div className="legal-content">{section.content}</div>
            </section>
          ))}
        </article>
      </div>
    </div>
  );
}
