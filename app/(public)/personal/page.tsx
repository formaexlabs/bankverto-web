import { headers } from "next/headers";
import { ArrowDown, Check, User } from "lucide-react";
import { faqPageSchema, personalMetadata, personalFinanceSchema, safeJsonLd } from "@/lib/seo";
import { BalanceMathVisual } from "@/app/components/caldera/FeatureVisuals";
import CapsuleButton from "@/app/components/caldera/CapsuleButton";
import FaqSection, { type FaqItem } from "@/app/components/caldera/FaqSection";
import { RevealBlock } from "@/app/components/caldera/MotionPrimitives";
import {
  AccountSwitcherDemo,
  NarrationToggleDemo,
  PersonalSubscriptionDemo,
  PersonalWorkflowTutorial,
} from "@/app/components/caldera/PersonalShowcaseDemos";
import styles from "@/app/components/caldera/WorkspaceShowcase.module.css";

const PERSONAL_FAQS: readonly FaqItem[] = [
  {
    question: "How does Bankverto turn UPI and NEFT codes into plain English?",
    answer:
      "Bankverto preserves the original bank narration for reference while generating a readable merchant description and expense category. Any manual edit you make inline stays protected against future overwrites.",
  },
  {
    question: "Can I track Savings, Current, and Credit Card accounts separately?",
    answer:
      "Yes. Group statements under dedicated accounts so each Savings, Current, or Credit Card account keeps its own closing balance history, statement count, and category breakdown.",
  },
  {
    question: "How does recurring subscription detection work?",
    answer:
      "Bankverto detects repeating charges across UPI AutoPay, Card Standing Instructions, and NACH mandates, lets you suppress false positives in one click, and includes practical cancellation steps.",
  },
  {
    question: "What happens to my uploaded bank statement PDF after processing?",
    answer:
      "Once your extracted transactions are verified and saved to your ledger, the raw source statement file is automatically purged from storage.",
  },
  {
    question: "Do Personal Finance and CA Workspaces share any data?",
    answer:
      "No. Your Personal statements, transactions, and files stay strictly separated from CA firm workspaces and are only accessible to you. They never share space or page allowances with any CA Workspace.",
  },
  {
    question: "Which file formats, export options, and payment rails are supported?",
    answer:
      "Supported inputs include digital PDFs, password-protected PDFs, scanned images (.png, .jpg, .jpeg), CSV, Excel (.xlsx, .xls), OFX, QFX, XML, and MT940 (.mt940, .sta). Personal exports provide CSV on all Personal plans, formatted Excel (.xlsx) on Personal Plus and Pro, and JSON on Personal Pro. Recognized payment rails include UPI, IMPS, NEFT, RTGS, NACH, BBPS, Card, ATM, Internet Banking, and Cheque.",
  },
];

export const metadata = personalMetadata;

export default async function PersonalShowcasePage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <div className={`${styles.page} ${styles.personalTheme}`}>
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: safeJsonLd(personalFinanceSchema) }}
      />
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: safeJsonLd(faqPageSchema(PERSONAL_FAQS)) }}
      />

      {/* Hero */}
      <section className={styles.hero} aria-label="Personal Finance Workspace overview">
        <div className={styles.heroCard}>
          <div>
            <span className={styles.eyebrow}>
              <User size={14} strokeWidth={2} aria-hidden="true" />
              Personal Finance Workspace
            </span>
            <h1 className={styles.heroTitle}>Every statement in plain English</h1>
            <p className={styles.heroLead}>
              Upload your bank and credit card statements to turn cryptic UPI, NEFT, and NACH codes into readable merchant names, isolated account balances, and clear recurring-spend controls.
            </p>
          </div>
          <div className={styles.heroActions}>
            <CapsuleButton href="/signup" variant="primary" size="lg">
              Start free personal account
            </CapsuleButton>
            <a href="#tutorial" className={styles.anchorLink}>
              Walk through the 5 steps
              <ArrowDown size={15} aria-hidden="true" />
            </a>
          </div>
        </div>

        <div className={styles.heroPreviewFrame}>
          <NarrationToggleDemo />
        </div>
      </section>

      {/* Interactive 5-Step Tutorial */}
      <section id="tutorial" className={styles.section} aria-labelledby="personal-tutorial-heading">
        <RevealBlock className={styles.sectionHead}>
          <span className={styles.sectionKicker}>Interactive walkthrough</span>
          <h2 id="personal-tutorial-heading" className={styles.sectionTitle}>
            Five steps to Excel or CSV export
          </h2>
          <p className={styles.sectionSubtitle}>
            Explore how a fictional Indian statement moves through Bankverto using sample data, with review before export.
          </p>
        </RevealBlock>
        <PersonalWorkflowTutorial />
      </section>

      {/* Deep-Dive Alternating Feature Rows */}
      <section className={styles.section} aria-label="Personal Finance features">
        <RevealBlock className={styles.featureRow}>
          <div className={styles.featureCopy}>
            <span className={styles.sectionKicker}>Readable narrations</span>
            <h2>Plain English for UPI, NEFT &amp; NACH</h2>
            <p>
              Toggle between the raw bank text and a clean merchant sentence anytime. Bankverto keeps the original narration, and manual edits you save stay locked.
            </p>
            <ul className={styles.featurePoints}>
              <li>
                <Check size={16} strokeWidth={2.2} className={styles.stepBulletIcon} aria-hidden="true" />
                <span>Works across UPI, NEFT, IMPS, Card SI, and NACH mandates</span>
              </li>
              <li>
                <Check size={16} strokeWidth={2.2} className={styles.stepBulletIcon} aria-hidden="true" />
                <span>Inline description and category edits stay protected</span>
              </li>
              <li>
                <Check size={16} strokeWidth={2.2} className={styles.stepBulletIcon} aria-hidden="true" />
                <span>Raw bank string stays accessible for verification</span>
              </li>
            </ul>
          </div>
          <div className={styles.featureVisual}>
            <NarrationToggleDemo />
          </div>
        </RevealBlock>

        <RevealBlock className={`${styles.featureRow} ${styles.featureRowReverse}`}>
          <div className={styles.featureCopy}>
            <span className={styles.sectionKicker}>Account isolation</span>
            <h2>Separate Savings, Current &amp; Credit Card tracking</h2>
            <p>
              Keep every bank account and card distinct so closing balances, statement counts, and spending categories stay separate.
            </p>
            <ul className={styles.featurePoints}>
              <li>
                <Check size={16} strokeWidth={2.2} className={styles.stepBulletIcon} aria-hidden="true" />
                <span>Dedicated account history and statement counts</span>
              </li>
              <li>
                <Check size={16} strokeWidth={2.2} className={styles.stepBulletIcon} aria-hidden="true" />
                <span>Supports PDF, CSV, Excel, OFX, XML, MT940, and scanned images</span>
              </li>
              <li>
                <Check size={16} strokeWidth={2.2} className={styles.stepBulletIcon} aria-hidden="true" />
                <span>Password-protected PDFs unlock inline during upload</span>
              </li>
            </ul>
          </div>
          <div className={styles.featureVisual}>
            <AccountSwitcherDemo />
          </div>
        </RevealBlock>

        <RevealBlock className={styles.featureRow}>
          <div className={styles.featureCopy}>
            <span className={styles.sectionKicker}>Recurring spend</span>
            <h2>Subscription detection &amp; practical cancel steps</h2>
            <p>
              Spot repeating monthly, quarterly, or annual charges across UPI AutoPay, NACH, and Card Standing Instructions. Suppress false positives or follow exact cancellation steps.
            </p>
            <ul className={styles.featurePoints}>
              <li>
                <Check size={16} strokeWidth={2.2} className={styles.stepBulletIcon} aria-hidden="true" />
                <span>Separates recurring mandates by payment rail</span>
              </li>
              <li>
                <Check size={16} strokeWidth={2.2} className={styles.stepBulletIcon} aria-hidden="true" />
                <span>One-click suppression for charges you no longer want tracked</span>
              </li>
              <li>
                <Check size={16} strokeWidth={2.2} className={styles.stepBulletIcon} aria-hidden="true" />
                <span>Clear, step-by-step UPI AutoPay and NACH revoke guides</span>
              </li>
            </ul>
          </div>
          <div className={styles.featureVisual}>
            <PersonalSubscriptionDemo />
          </div>
        </RevealBlock>

        <RevealBlock className={`${styles.featureRow} ${styles.featureRowReverse}`}>
          <div className={styles.featureCopy}>
            <span className={styles.sectionKicker}>Accuracy &amp; privacy</span>
            <h2>Balance checks, automatic file removal &amp; clean exports</h2>
            <p>
              Every extracted statement checks opening-to-closing balance math. Uncertain entries wait for your confirmation, source files are purged after commit, and exports download cleanly as Excel or CSV.
            </p>
            <ul className={styles.featurePoints}>
              <li>
                <Check size={16} strokeWidth={2.2} className={styles.stepBulletIcon} aria-hidden="true" />
                <span>Row-by-row balance verification before you export</span>
              </li>
              <li>
                <Check size={16} strokeWidth={2.2} className={styles.stepBulletIcon} aria-hidden="true" />
                <span>Raw PDF purged automatically after processing commits</span>
              </li>
              <li>
                <Check size={16} strokeWidth={2.2} className={styles.stepBulletIcon} aria-hidden="true" />
                <span>Clean Excel (.xlsx) and CSV downloads anytime</span>
              </li>
            </ul>
          </div>
          <div className={styles.featureVisual}>
            <BalanceMathVisual />
          </div>
        </RevealBlock>
      </section>

      <FaqSection
        subtitle="Clear answers on plain-English narrations, per-account tracking, subscription mandates, and privacy."
        items={PERSONAL_FAQS}
      />

      {/* Final CTA */}
      <section className={styles.finalCta} aria-label="Get started with Personal Finance">
        <div className={styles.finalCtaCopy}>
          <h2>Start with 10 free pages every month</h2>
          <p>
            Try Bankverto with your own bank or credit card statement. Upgrade to Personal Plus or Personal Pro only when you need more pages.
          </p>
        </div>
        <div className={styles.finalCtaActions}>
          <CapsuleButton href="/signup" variant="primary" size="lg">
            Create free account
          </CapsuleButton>
          <CapsuleButton href="/pricing" variant="outline" size="lg">
            Compare plans
          </CapsuleButton>
        </div>
      </section>
    </div>
  );
}
