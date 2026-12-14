import type { FaqItem } from "@/lib/seo";

/**
 * Caldera-styled native <details> FAQ disclosure list.
 * Keeps markup semantic, keyboard-accessible, and 100% aligned with FAQPage JSON-LD.
 */
export default function FaqSection({
  title,
  subtitle,
  faqs,
}: {
  title: string;
  subtitle?: string;
  faqs: FaqItem[];
}) {
  return (
    <section style={{ marginTop: 56, marginBottom: 48 }}>
      <div style={{ marginBottom: 24, maxWidth: 720 }}>
        <h2 className="caldera-section-heading" style={{ fontSize: "clamp(30px, 3.6vw, 48px)" }}>
          {title}
        </h2>
        {subtitle ? (
          <p style={{ margin: "12px 0 0", fontSize: 16, color: "var(--color-muted)", lineHeight: 1.55 }}>
            {subtitle}
          </p>
        ) : null}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {faqs.map((item) => (
          <details
            key={item.question}
            className="caldera-panel-cream"
            style={{
              borderRadius: 16,
              padding: "18px 22px",
            }}
          >
            <summary
              style={{
                cursor: "pointer",
                fontWeight: 600,
                fontSize: 16,
                lineHeight: 1.45,
                color: "var(--color-ink)",
                listStylePosition: "outside",
              }}
            >
              {item.question}
            </summary>
            <p
              style={{
                margin: "12px 0 0",
                fontSize: 15,
                lineHeight: 1.6,
                color: "var(--color-muted)",
                maxWidth: "74ch",
              }}
            >
              {item.answer}
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}
