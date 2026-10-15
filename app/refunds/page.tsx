import Link from "next/link";
import LegalLayout from "../components/LegalLayout";
import { publicPageMetadata } from "@/lib/seo";
export const metadata = publicPageMetadata({
  path: "/refunds",
  title: "Refunds & Cancellation | Bankverto",
  description:
    "Review Bankverto subscriptions, cancellation, refund requests, CA processing page packs, payment issues and consumer grievance procedures.",
});
export default function Refunds() {
  return (
    <LegalLayout
      title="Refunds & cancellation"
      version="October 13, 2026"
      summary="When paid checkout opens, subscription renewals are limited to the billing cycles configured with the payment provider and may be cancelled early. CA page packs are one-time purchases. Consumer remedies remain available."
    >
      <h2>Before you pay</h2>
      <p>
        All online prices are in Indian rupees (INR). Applicable tax treatment
        depends on the verified supplier&apos;s registration and the
        transaction. Check the final amount shown before authorising a payment.
        Monthly and annual subscriptions have different billing periods; an
        annual price is charged for the year. Checkout is available only for an
        active, configured plan. Free access does not require a payment card.
      </p>
      <h2>Cancel a subscription</h2>
      <p>
        Use Billing in the subscribed Personal or CA workspace to request
        cancellation. Cancellation stops future scheduled charges according to
        the provider&apos;s confirmed timetable; a subscription also ends when
        its configured billing cycles are exhausted unless a new valid
        arrangement is made. Access normally continues through an already-paid
        period unless a payment or legal issue requires otherwise. Cancelling
        does not itself refund the current period or delete your records.
        Cancelling a bank mandate alone may not cancel your Bankverto
        subscription; check Billing too. If cancellation cannot be completed,
        contact support before the next renewal.
      </p>
      <h2>When you can request a refund</h2>
      <p>
        Report a duplicate charge, an unauthorized charge, a paid service that
        was not supplied, or a material service defect through{" "}
        <Link href="/support">Help & privacy requests</Link>. We investigate
        these requests and provide a refund or another remedy where due. For a
        change of mind after paid checkout becomes available, request a refund
        within seven calendar days of purchase if no paid processing capacity or
        paid feature has been used. We review the payment and usage records
        before confirming eligibility. This voluntary policy does not limit
        remedies required by Indian consumer law.
      </p>
      <h2>CA processing page packs</h2>
      <p>
        Page packs are one-time purchases, do not automatically renew, and add
        capacity to the selected workspace. For a change of mind, an entirely
        unused pack can be considered for a refund within seven calendar days.
        Used credits are not ordinarily refundable under that voluntary policy;
        duplicate charges, non-delivery and statutory remedies are assessed
        separately. Credits cannot be exchanged for cash or transferred to
        another workspace.
      </p>
      <h2>Payment pending or failed</h2>
      <p>
        If your bank shows a debit but Billing has not confirmed the purchase,
        do not pay again immediately. Send the payment reference and the
        approximate time and amount. Bankverto checks the provider record before
        activating access or resolving the charge. A browser success message
        alone is not proof of a completed payment.
      </p>
      <h2>How refunds are returned</h2>
      <p>
        An approved refund is initiated through the payment provider to the
        original payment method. We provide the refund reference when available.
        The provider, bank and payment network determine when it appears in your
        account; we will give the applicable estimate when the refund is
        initiated. Bankverto does not require an OTP, UPI PIN, card PIN or
        online-banking password to refund a payment.
      </p>
      <h2>Raise or escalate a complaint</h2>
      <p>
        Include your request or payment reference, purchase date and a short
        description of the issue. In-app requests receive a reference and a
        recorded copy immediately. Consumer complaints are to be acknowledged
        within 48 hours and resolved within one month. You may also use the{" "}
        <a
          href="https://consumerhelpline.gov.in/"
          target="_blank"
          rel="noopener noreferrer"
        >
          National Consumer Helpline
        </a>{" "}
        or approach the competent consumer commission; contacting us does not
        waive those rights.
      </p>
    </LegalLayout>
  );
}
