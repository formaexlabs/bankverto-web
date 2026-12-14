import { Plus } from "lucide-react";

export type FaqItem = {
  question: string;
  answer: string;
};

type FaqSectionProps = {
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  items: readonly FaqItem[];
};

export default function FaqSection({
  eyebrow = "FAQ",
  title = "Frequently asked questions",
  subtitle,
  items,
}: FaqSectionProps) {
  return (
    <section className="caldera-faq-section" aria-label={title}>
      <div className="caldera-faq-header">
        {eyebrow ? <span className="caldera-faq-eyebrow">{eyebrow}</span> : null}
        <h2 className="caldera-section-heading caldera-faq-title">{title}</h2>
        {subtitle ? <p className="caldera-faq-subtitle">{subtitle}</p> : null}
      </div>

      <div className="caldera-faq-list">
        {items.map((item) => (
          <details key={item.question} className="caldera-faq-item">
            <summary className="caldera-faq-summary">
              <span className="caldera-faq-question">{item.question}</span>
              <span className="caldera-faq-icon" aria-hidden="true">
                <Plus size={16} strokeWidth={2} />
              </span>
            </summary>
            <div className="caldera-faq-answer-wrap">
              <p className="caldera-faq-answer">{item.answer}</p>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
