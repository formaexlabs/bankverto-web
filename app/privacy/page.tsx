import Link from "next/link";
import LegalLayout from "../components/LegalLayout";
export default function Privacy() {
  return (
    <LegalLayout
      title="Privacy Policy"
      version="October 15, 2026"
      reviewed="October 17, 2026"
      summary="Bankverto uses your statements and account information to provide the tools you choose. AI processing may involve personal information and can make mistakes. Upload only documents you have permission to process, and check the results against the original."
    >
      <h2>Who handles your information</h2>
      <p>
        Bankverto is an independently operated software service using
        Formaexlabs as its trading name. You can contact us without signing in
        through the <Link href="/contact#privacy">public privacy contact</Link>.
        For personal workspaces,
        Bankverto handles account information and requested financial
        processing. For a CA workspace, the practice determines the purposes of
        its client processing and grants role-based access. Bankverto processes
        records to provide the functions requested by the practice.
      </p>
      <p>
        When you contact support, we use the contact details, message, request
        reference and replies you provide to verify and handle your request.
        Send document or payment references where possible, with unrelated
        financial details masked. Do not send passwords, OTPs or full bank or
        card details. Support information is used to handle the request and
        associated disputes, security or recordkeeping needs.
      </p>
      <h2>Information and purposes</h2>
      <p>
        We use your email, sign-in records, workspace membership, uploaded
        statements, extracted transactions, corrections and saved merchant rules
        to run your account and process your documents. CA practice managers may
        also enter invoice numbers, counterparties, client assignments, invoice
        dates, currencies, amounts and payment directions, then associate these
        manually entered records with existing statement transactions. This
        invoice register does not upload or extract invoice PDFs, and matching
        decisions are made by authorized practice managers. Usage records help
        us enforce plan limits. Billing references help us record and check
        payments. Security logs, error events and support requests help prevent
        abuse and resolve problems. Uploaded statements can contain names,
        addresses, account details and financial activity about you or others.
      </p>
      <h2>India: notice, authority and your choices</h2>
      <p>
        Bank statements contain personal and financial information. Before
        uploading, you receive a processing notice and must positively
        acknowledge that you have authority to supply the documents and request
        extraction and AI enrichment. We record the notice version, document,
        account and acknowledgement time. CA practices must have the necessary
        authority from their clients and control access to client records.
        Necessary browser storage and acceptance of general terms do not replace
        this separate upload acknowledgement.
      </p>
      <p>
        You can decline processing by not uploading. To stop further processing
        of an uploaded statement, remove it through the statement deletion
        workflow where your role permits, or contact us for assistance. Export
        any records you need first. You can withdraw consent or raise an
        objection through Help & privacy requests; we explain any records
        retained for a legal obligation or unresolved dispute. Financial
        information is not a reason to request your UPI PIN, OTP, Aadhaar
        authentication, card PIN or online-banking password.
      </p>
      <h2>Other applicable legal grounds</h2>
      <p>
        Where EU or UK law applies, account and requested processing activities
        generally support performing our contract; fraud prevention and service
        security support legitimate interests; billing records may be needed for
        legal obligations. Where consent is required, we ask for a separate,
        specific choice. Accepting the Terms does not provide blanket consent
        for unrelated uses of financial information.
      </p>
      <h2 id="money-assistant-processing">
        Service providers and Money Assistant
      </h2>
      <p>
        Supabase provides authentication, database and private file storage.
        Vercel hosts the application and processing services. Cloudflare Workers
        AI receives transaction descriptions for required statement enrichment
        and, for Money Assistant, your question and selected financial summaries
        only when you explicitly choose an AI answer and the processing service
        is configured. Calculated Money Assistant summaries do not send your
        question or summaries to the AI provider. Long numerical and
        alphanumeric references are redacted from enrichment text, but
        descriptions and names may still contain personal information.
        Transaction enrichment is part of the statement processing you request.
        Necessary cookies do not authorize unrelated uses of your financial
        data. Razorpay is the payment checkout provider when paid checkout is
        enabled. When checkout is enabled and you choose to use it, Razorpay
        handles payment information under its own notices. Bankverto does not
        collect your online-banking password or ask you to enter card
        credentials directly into its own forms.
      </p>
      <p>
        Cloudflare&apos;s published Workers AI data-use terms state that it does
        not use customer content to train AI models. For standard inference,
        its published retention commitment has exceptions for legal or security
        needs and features that store content. Operational metadata may be
        retained. The Bankverto application calls Workers AI directly
        and does not intentionally submit prompts to a separate AI Gateway or
        storage service. These descriptions do not establish Cloudflare&apos;s
        complete operational logging or account-specific retention settings; its
        published terms and the applicable provider agreement govern those
        activities. Processing is not represented as India-only. If processing
        is temporarily unavailable, existing accessible records remain available
        for review and export. A saved job may require a retry when available
        capacity returns.
      </p>
      <p>
        AI output can be inaccurate. Amounts, dates and balances from the source
        are kept separate from AI suggestions. Do not upload third-party
        statements unless you have authority to process them.
      </p>
      <h2 id="statement-processing">Statement processing and external AI</h2>
      <p>
        For uploaded statements, Bankverto processes the file, transaction
        dates, amounts, currency, running balances, descriptions, references and
        payee or merchant names where present. Extraction and organisation
        create transaction records for your workspace. Bankverto uses Cloudflare
        Workers AI as an external processor, not on-device AI. When statement
        enrichment is enabled, selected transaction narration and
        merchant-related context are sent to Cloudflare. Names or other personal
        information may remain despite reference redaction. We do not send the
        original full PDF to Workers AI for this text-enrichment step. This is
        external processing, not an assurance that data stays solely within
        Bankverto or that Cloudflare collects no operational metadata. Do not
        submit another person’s statements without authority.
      </p>
      <h2>Access and sharing</h2>
      <p>
        Personal-workspace data is restricted to your account and authorized
        service administration. CA workspace owners, authorized staff and
        client-portal users can access only the practice records permitted by
        their membership and client assignments. Information may also be
        disclosed when legally required or needed to investigate abuse.
        Bankverto has no advertising-data sale or cross-context advertising
        feature.
      </p>
      <h2>Retention and deletion</h2>
      <p>
        Original statement files are used temporarily for processing and failure
        recovery. Immediately after extracted transactions are saved
        successfully, Bankverto removes the original from active file storage
        and deletes OCR and AI recovery checkpoints. Worker scratch files,
        including temporary PDF and OCR copies, are removed when each extraction
        task ends, including errors and timeouts. Queue messages contain job
        identifiers and dispatch authorization, not statement files, passwords
        or transaction contents. If storage deletion is interrupted or
        unavailable, a durable cleanup record and delivery retries preserve the
        deletion task; a scheduled sweep retries outstanding work. A completed
        transaction record is not a guarantee that a provider outage has already
        allowed file deletion to finish. Source downloads and previews are
        disabled after successful processing. Keep your own original for
        checking results; it cannot be downloaded from Bankverto after
        processing. Interrupted, password-protected and failed jobs retain their
        inputs and checkpoints only to allow recovery until you delete the
        statement or request removal. Extracted transactions, source references
        and necessary review evidence remain until you or an authorized manager
        delete the records. Storage failures, unreferenced objects or provider
        backups require separate reconciliation; provider backup rotation and
        internal retention are outside this application deletion operation.
        Deleting a statement does not erase monthly usage counters. Removing a
        linked statement transaction removes its invoice-match association; the
        separately entered invoice remains in the register until a manager
        removes it or the related CA client/workspace is deleted. Manager
        actions concerning invoices create audit entries, which may be retained
        according to audit, dispute and legal-record needs. Download links for
        background exports expire after seven days. Retention is determined by
        the purpose of each record: account records support your active account;
        durable usage counters prevent repeated quota claims; payment records
        support reconciliation, disputes and legally required recordkeeping;
        security records support investigation and abuse prevention; acceptance
        records preserve the version agreed at signup. We assess legal holds and
        unresolved disputes before removing records retained for those purposes.
        Provider backups may retain copies until their backup rotation expires;
        a restoration requires separate checks to prevent deleted material
        reappearing in ordinary access. Ask us for the retention details
        relevant to your account before uploading information subject to a
        special retention requirement.
      </p>
      <h2>International processing</h2>
      <p>
        The database is hosted in India. Hosting, support, AI and payment
        providers may process information elsewhere. Access to the website from
        a country does not mean your data is stored there. Transfers of
        sensitive financial information require the applicable level of
        protection and a necessary lawful contract or consent under applicable
        Indian rules. A checkbox does not establish provider safeguards or
        override provider restrictions. Contractual transfer safeguards and any
        jurisdiction-specific processing arrangements must be established where
        required.
      </p>
      <h2>Your choices and rights</h2>
      <p>
        Use <Link href="/support">Help & privacy requests</Link> to request
        access, correction, portability, deletion, restriction, objection or
        withdrawal of consent. We may need to verify your identity to protect
        your records. A workspace organization may need to handle requests
        concerning its client records.
      </p>
      <p>
        You can also email the <Link href="/contact#privacy">privacy contact</Link>
        {" "}if you cannot sign in. Explain the request and the account or CA
        practice concerned. We confirm any identity checks, action taken and
        relevant reason for retaining records or declining a request. Ask for
        a review in the same email thread or Help ticket if you disagree with
        the response. Withdrawing consent affects future processing that relies
        on that consent; it does not undo processing already lawfully completed.
        Some requested features may stop working if the information needed to
        provide them is removed or further processing is declined.
      </p>
      <p>
        EU and UK users may also complain to their local data-protection
        authority. US state rights, including California rights where
        applicable, may include knowing, correcting and deleting information,
        limits on certain uses, and protection against discriminatory treatment
        for exercising rights. Indian users can request information about
        processing, access and correction, erasure, withdrawal of consent and
        grievance redressal as provided by applicable law. Rights under the
        Digital Personal Data Protection Act and Rules apply as their relevant
        provisions come into force; the law has a phased commencement. We
        support privacy requests through the contact below; necessary cookies
        are not consent to financial-data processing. UAE rights depend on the
        applicable federal or free-zone framework. These rights can have legal
        exceptions.
      </p>
      <h2>Objecting to processing</h2>
      <p>
        Where applicable law gives you a right to object to processing based on
        legitimate interests, you can raise an objection through{" "}
        <Link href="/support">Help & privacy requests</Link>. We will assess the
        request and the legal grounds for continuing or stopping that
        processing. Bankverto does not use statement classification to make
        lending, insurance or eligibility decisions about you.
      </p>
      <h2>Children, security and changes</h2>
      <p>
        Bankverto accounts are for people aged 18 or older managing their own
        finances or authorised professional work. Signup requires an explicit
        adult confirmation. A practice is responsible for the lawful authority
        needed to process records relating to its clients or other individuals,
        including any special rules for children’s information. Access controls,
        private storage and restricted backend credentials reduce risk; they
        cannot guarantee perfect security. We may update this policy and will
        identify the version here. We will show you any significant change that
        requires a new choice or notice in the product.
      </p>
    </LegalLayout>
  );
}
