import Link from "next/link";
import LegalDocumentLayout from "@/components/public/LegalDocumentLayout";
export default function Terms() {
  return (
    <LegalDocumentLayout
      title="Terms of service & software licence"
      version="November 1, 2026"
      summary="Your records remain yours. Use BankVerto only for statements you are authorized to process, and check extracted transactions against the source. These terms cover account access, usage, billing and legal rights."
    >
      <h2>Using BankVerto</h2>
      <p>
        Formaexlabs provides BankVerto to read statements, help you review
        transactions, and prepare financial summaries and accounting records.
        You must be at least 18 years old and legally able to enter into this
        agreement. If you act for an organization, you must have authority to do
        so.
      </p>
      <p>
        BankVerto is delivered online; no physical goods are shipped. Access and
        processing capacity for a paid purchase are supplied to the selected
        workspace after payment verification. Contact us through the public
        <Link href="/contact"> customer-care page</Link> if payment is confirmed
        but access is missing, or if you cannot sign in to raise a complaint.
      </p>
      <h2 id="software-licence">Software licence (EULA)</h2>
      <p>
        While you meet these terms and your plan conditions, you have a limited,
        non-exclusive right to access and use BankVerto for your own finances or
        your authorized professional work. Account access may not be transferred
        or resold. BankVerto and its licensors keep the rights to the software,
        branding and service; you keep the rights to your records and exports.
        This licence does not give us ownership of your bank statements.
      </p>
      <p>
        Do not copy or redistribute the software, remove ownership notices,
        bypass access controls or use another person’s account. Restrictions on
        examining, adapting or reverse engineering software apply only to the
        extent allowed by law; mandatory interoperability rights and separate
        open-source licences remain unaffected. Authorized practice members
        may use the service within the permissions and plan assigned to them.
      </p>
      <h2>Your account and documents</h2>
      <p>
        Keep account credentials secure and maintain access to your recovery
        email. Upload only information you are entitled to process. You keep the
        rights to your uploaded content and authorize the processing needed to
        provide the tools you request. CA workspace owners are responsible for
        client authorization and the access they grant to staff and clients.
      </p>
      <p>
        Original statement files are deleted after successful processing. Keep
        your own copy for review and any recordkeeping obligation. Extracted
        records remain available until deleted. Interrupted or failed processing
        retains temporary inputs for recovery; the Privacy Policy explains
        cleanup retries and provider limitations.
      </p>
      <h2>Review before relying on results</h2>
      <p>
        OCR, extraction and AI categorization can make mistakes or leave records
        incomplete. Check results against the original documents before using
        them for accounting, tax, financial decisions or other important
        purposes. BankVerto is software, not a bank or a provider of regulated
        financial, tax, legal or audit advice. An extraction-quality indicator
        may help identify records needing review; it does not certify
        correctness or completeness.
      </p>
      <h2 id="regulatory-role">Service scope and regulated records</h2>
      <p>
        BankVerto processes files you upload. It does not connect directly to
        banks through the RBI Account Aggregator framework, hold deposits,
        initiate bank transfers or act as your investment adviser. We do not
        represent BankVerto as an RBI-licensed Account Aggregator. A financial
        account in the workspace is an organizational record for your uploads.
        If your practice needs a data-processing agreement, regulated
        service-provider contract or particular residency or transfer terms,
        contact us to establish those arrangements before supplying the records.
        These Terms alone are not a regulatory approval or a representation
        that every regulated outsourcing requirement has been met.
      </p>
      <h2>Plans, payment and cancellation</h2>
      <p>
        Personal Finance and CA Workspace have separate subscriptions, features
        and allowances. The price and charging currency are shown before you authorize payment. A displayed currency does not mean checkout is available in that currency. Your bank or payment provider may charge its own conversion or cross-border fees. Tax treatment depends on the
        supplier&apos;s verified registration and applicable law. Check the
        displayed final amount before authorising a payment; if it differs from
        the advertised price, do not proceed and contact support. The price,
        billing interval, renewal schedule and limits shown at checkout apply to
        a purchase. An annual price is charged for the year, not each month.
        Free plans are available. Paid purchases require an active, configured
        checkout. Subscriptions may renew during the fixed number of billing
        cycles configured with the payment provider, unless cancelled earlier. A
        subscription does not authorize charges beyond its configured term
        without any further valid arrangement. Check the provider&apos;s
        subscription confirmation and Billing for the renewal schedule, term,
        status and cancellation date. Cancellation normally leaves access in
        place through a period already paid for, subject to payment and legal
        issues. Plan changes take effect according to the confirmed provider
        schedule.
      </p>
      <p>
        Monthly usage allowances reset on the first day of each UTC calendar
        month (05:30 IST). This quota month is separate from the Indian
        April–March financial year. Personal and CA have separate free upload
        allowances. The CA Free upload allowance is shared across Free practices
        owned by the same account. Deleting a document does not restore used
        allowance. Reprocessing the same document does not charge its
        already-counted pages again. CA page packs add processing capacity to
        their selected workspace. Purchased page credits do not expire; using them
        requires an active paid CA plan. Read the{" "}
        <a href="#refunds">Refunds & cancellation policy</a> before
        purchasing. Billing disputes can be raised through{" "}
        <Link href="/support">Help & privacy requests</Link>; mandatory consumer
        remedies remain available.
      </p>
      <h2>Acceptable use</h2>
      <p>
        Do not upload malware, attempt unauthorized access, misrepresent another
        person’s authority, circumvent usage limits, or disrupt the service. We
        may restrict access for abuse, legal requirements or unpaid charges.
        Where appropriate, we will explain what you need to do to resolve the
        issue.
      </p>
      <h2>Service changes and ending use</h2>
      <p>
        Features may change as the product develops. We do not promise
        uninterrupted availability or compatibility with every statement format. This does not remove any statutory service-quality obligation or consumer remedy.
        The software licence ends when your account is closed or access is lawfully terminated. You may stop using the service, export supported records, cancel
        subscriptions and request account deletion. Some billing, usage,
        acceptance and security records may remain for their relevant purposes.
      </p>
      <h2>Privacy and rights</h2>
      <p>
        The <Link href="/privacy">Privacy Policy</Link> and{" "}
        <Link href="/privacy#cookies">Cookie Policy</Link> explain information handling
        and browser storage. These terms do not exclude rights or remedies that
        cannot lawfully be excluded in your country, including applicable
        consumer and data-protection rights in the US, UK, UAE, EU and India.
      </p>
      <h2>Indian law and consumer remedies</h2>
      <p>
        Indian law governs these terms, subject to any mandatory protections
        that apply to you. Disputes may be brought before the courts or consumer
        commissions with jurisdiction under applicable law. These terms do not
        require arbitration or restrict a consumer’s statutory choice of forum.
        BankVerto does not file income-tax or GST returns on your behalf, move
        money between bank accounts, or provide bank or investment services.
        Ledger mapping, Tally preparation and tax-related categories are review
        aids; a bank statement is not a GST tax invoice and does not establish
        input-tax-credit eligibility.
      </p>
      <h2>Questions and changes</h2>
      <p>
        Use <Link href="/support">Help & privacy requests</Link> for service,
        billing or legal questions. The version above identifies these terms and the software licence. We
        will ask you to accept significant changes when required. Continuing to
        use the service does not replace a specific consent action required by
        law.
      </p>
      <h2 id="refunds">Refunds &amp; cancellation</h2>
      <h3>Before you pay</h3>
      <p>
        The charging currency and price are shown before payment. Availability of a currency does not enable checkout in that currency. Applicable tax treatment
        depends on the verified supplier&apos;s registration and the
        transaction. Check the final amount shown before authorising a payment.
        Monthly and annual subscriptions have different billing periods; an
        annual price is charged for the year. Checkout is available only for an
        active, configured plan. Free access does not require a payment card.
      </p>
      <h3>Digital delivery</h3>
      <p>
        BankVerto supplies online software access and processing capacity;
        nothing is physically shipped. Paid access or page credits are added to
        the selected workspace after payment is verified. If you were charged
        but access or credits are missing, contact support before paying again.
      </p>
      <h3>Cancel a subscription</h3>
      <p>
        Use Billing in the subscribed Personal or CA workspace to request
        cancellation. Cancellation stops future scheduled charges according to
        the provider&apos;s confirmed timetable; a subscription also ends when
        its configured billing cycles are exhausted unless a new valid
        arrangement is made. Access normally continues through an already-paid
        period unless a payment or legal issue requires otherwise. Cancelling
        does not itself refund the current period or delete your records.
        Cancelling a bank mandate alone may not cancel your BankVerto
        subscription; check Billing too. If cancellation cannot be completed,
        contact support before the next renewal. We do not charge a separate
        cancellation fee. We confirm the cancellation outcome and effective
        date; submitting a support request alone is not provider confirmation.
      </p>
      <h3>When you can request a refund</h3>
      <p>
        Report a duplicate charge, an unauthorized charge, a paid service that
        was not supplied, or a material service defect through{" "}
        <Link href="/support">Help & privacy requests</Link>. We investigate
        these requests and provide a refund or another remedy where due. For a
        change of mind, request a refund
        within seven calendar days of purchase if no paid processing capacity or
        paid feature has been used. We review the payment and usage records
        before confirming eligibility. This voluntary policy does not limit
        remedies required by applicable consumer law.
      </p>
      <p>
        The seven-day unused-purchase condition applies only to our voluntary
        change-of-mind policy. It does not impose a seven-day limit on complaints
        about duplicate or unauthorized charges, non-delivery, defects or other
        statutory remedies. A refund decision is communicated after review; a
        support receipt is not automatic approval.
      </p>
      <h3 id="consumer-withdrawal">EU, EEA and UK consumer withdrawal</h3>
      <p>
        Where distance-contract withdrawal rights apply, consumers normally have
        14 days from concluding the contract to withdraw without giving a reason.
        This statutory period takes priority over our voluntary seven-day
        unused-purchase policy. Accepting general Terms or beginning to use a
        feature does not by itself waive that right. Any lawful early-performance
        charge or loss of a digital-content withdrawal right requires the
        applicable specific information, consent and acknowledgement; we do not
        infer those from general policy acceptance.
      </p>
      <p>
        To exercise an applicable right, contact our <Link href="/contact#billing">public billing contact</Link>
        {" "}or send a billing request in <Link href="/support">Help</Link>. Say
        “I withdraw from this contract”, identify your purchase and account, and
        include the purchase date or payment reference if available. A clear
        statement is enough; no particular wording is required. We confirm
        receipt and handle the remedy and any permitted adjustment under the
        applicable law. A statutory refund deadline takes priority over a
        general payment-provider estimate. Ending future renewals and withdrawing
        from the current purchase are different actions; tell us which you need.
      </p>
      <h3>CA processing page packs</h3>
      <p>
        Page packs are one-time purchases, do not automatically renew, and add
        capacity to the selected workspace. Purchased credits do not expire and
        are used after the monthly allowance, while a paid CA plan is active.
        For a change of mind, an entirely
        unused pack can be considered for a refund within seven calendar days.
        Used credits are not ordinarily refundable under that voluntary policy;
        duplicate charges, non-delivery and statutory remedies are assessed
        separately. Credits cannot be exchanged for cash or transferred to
        another workspace.
      </p>
      <h3>Payment pending or failed</h3>
      <p>
        If your bank shows a debit but Billing has not confirmed the purchase,
        do not pay again immediately. Send the payment reference and the
        approximate time and amount. BankVerto checks the provider record before
        activating access or resolving the charge. A browser success message
        alone is not proof of a completed payment.
      </p>
      <h3>How refunds are returned</h3>
      <p>
        We initiate an approved refund through Razorpay to the original payment
        method without undue delay and provide the refund reference when
        available. Normal refunds commonly appear within 5–7 working days
        after initiation; some payment methods or banks can take up to 10 days.
        This is an estimate, not a guaranteed credit date. We give the applicable
        estimate and explain any known initiation delay. If the stated time
        passes, reply with your request and refund references so we can trace
        the refund with the provider. BankVerto does not require an OTP, UPI PIN,
        card PIN, online-banking password or a further payment to refund you.
      </p>
      <h3>Raise or escalate a complaint</h3>
      <p>
        Use <Link href="/contact#billing">our public billing contact</Link> even
        if you cannot sign in. Include your request or payment reference, purchase date and a short
        description of the issue. In-app requests receive a reference and a
        recorded copy immediately; this is not a refund decision. Consumer complaints are to be acknowledged
        within 48 hours and resolved within one month. You may also use the{" "}
        <a
          href="https://consumerhelpline.gov.in/"
          target="_blank"
          rel="noopener noreferrer"
        >
          National Consumer Helpline
        </a>{" "}
        or approach the competent consumer commission. If an answer is overdue
        or does not resolve your complaint, reply to the same email or reopen
        your Help ticket and ask for a review. Contacting us does not
        waive those rights.
      </p>
    </LegalDocumentLayout>
  );
}
