# Bankverto international launch review

23 October 2026. Scope: India, EU/EEA, UK, US and UAE; file-based statement processing, Personal/CA workspaces, optional AI and Razorpay checkout. This is an implementation/applicability review, not a certificate of compliance or a conclusion that every country is ready for launch.

## Delivered in this revision

- Terms include an explicit software licence (EULA); `/eula` redirects to the single licence text in `/terms#software-licence`.
- Privacy notice explains data categories, purposes, controller/practice roles, external AI, retention, transfers and regional requests. Provider roles and public notices have a dedicated `/subprocessors` directory.
- Public contact and signed-in Help explain privacy appeals. Existing `objection` tickets and follow-up/reopen workflows carry appeals; no new privileged access or automated legal decision was added.
- Refund policy distinguishes voluntary seven-day unused-purchase refunds from applicable EU/EEA/UK withdrawal rights. General acceptance does not waive those rights or authorize early-performance charges.
- Terms/Privacy version `2026-10-23` is recorded for new signup and explicit in-account acceptance. Existing acceptance records are preserved. A paired `2026-10-15` rollout grace expires on 27 October 2026 UTC; mixed versions and absent adult confirmation are rejected. Processing-notice and optional AI versions are unchanged because their processing purposes have not changed.
- Homepage no longer implies India-only use or lists obsolete upload formats. It describes defined native formats without claiming every bank/layout is verified. Charging still depends on the enabled catalogue and provider approval.
- Oxfords/No AI Slop refinement removes decorative heading labels, scroll/mount reveals, accent rails, lift-on-hover and text below 11px. Neutral surfaces replace warm backgrounds; existing licensed Plus Jakarta Sans and Ember identity remain. Public policy pages get an index and aligned fact rows. The statement example appears alongside the desktop introduction.

## Applicability and remaining evidence

| Area | What applies or needs a decision | Evidence still required |
| --- | --- | --- |
| EULA and consumer terms | The software licence is part of Terms; it is not legislation. Mandatory local consumer protections prevail. New terms are not silently attributed to prior users. | Notify existing users appropriately and obtain required acceptance. Retain a durable purchase/contract confirmation. Review country-specific consumer obligations before paid targeting. |
| India: DPDP | Relevant Act/Rules commence in phases. Most substantive Rules have an 18-month phase from the November 2025 Gazette; Rule 4 has a one-year phase. Existing notice/rights controls help, but do not establish full compliance. | Record processing inventory, lawful purposes/authority, grievance owner, incident duties, children's-data handling and upcoming obligations. Review Rules 6/8 one-year retention scope before May 2027; do not silently retain original statements contrary to the deletion design. |
| IT Act / SPDI / CERT-In | Assess the currently operative IT/SPDI provisions and DPDP transition. Financial records are sensitive. Covered organizations have CERT-In reporting, point-of-contact and ICT-log obligations. | Actual named owner/point of contact, incident exercise and reporting process; secure in-India coverage of required ICT logs for 180 days. The existing 190-day application event trail is partial coverage, not infrastructure-wide proof. |
| RBI / Account Aggregator | No live bank connection or AA integration is implemented, and no RBI licence is claimed. File upload alone is not a documented legal classification or exemption. AA directions define a regulated business and FIUs require financial-sector regulation. | Confirm the file-processing model's classification. Before AA connectivity, establish the eligible role, licensed partner and applicable consent/security contracts. Razorpay merchant approval does not grant an AA licence. |
| EU / EEA GDPR | Deliberately offering services to people in the EEA can engage territorial scope; free access can count. Controller/processor roles, notices, rights, security and accountability depend on the activity. | Article 28 customer/vendor terms, actual parties and instructions; transfer mapping/assessment and the appropriate mechanism; Article 27 representative/exemption decision, DPO/DPIA screening and breach response. Direct collection and onward transfers must be assessed separately. |
| UK GDPR | Separate UK territorial, representative and transfer analysis is needed. | UK representative/exemption decision and any applicable IDTA/Addendum/assessment. An EU arrangement alone is not evidence of UK coverage. |
| US GLBA | Financial institutions are defined by activities, more broadly than banks; data processors and tax preparers can be covered. Do not infer exemption because Bankverto does not lend or hold money. A practice may also require regulated service-provider safeguards. | Written activity/jurisdiction classification. Where covered: qualified oversight, risk assessment, security program, MFA/access controls, vendor oversight and breach process. No GLBA-compliance badge or fully implemented program is claimed. |
| US state privacy / security | Thresholds, exemptions, sensitive-data rules, appeals and opt-out signals vary by state and activity. Being below one state's threshold does not remove security/breach duties. | Maintain a residence/volume/revenue applicability register, including CCPA/CPRA and other targeted states. Monitor changing thresholds. Validate required request/appeal deadlines, agent handling, processor contract terms and breach notification. No sale/targeted advertising is implemented; do not add an inert opt-out control. |
| UAE | Federal PDPL, free-zone and financial-sector regimes require separate scope decisions. | Determine the actual customer/location/regime, transfer basis and any local representation or contracting requirements before targeted onboarding. |
| Cross-border sales | Payment activation, export/FEMA/RBI obligations, taxes and consumer duties are separate from format/currency support. | Razorpay international approval and live catalogue; legal supplier and tax/invoice decisions; EU/UK VAT, US state sales-tax nexus and UAE VAT assessment as applicable. No tax registrations or domain purchases were made. |

## Operational gaps cannot be resolved by website copy

The previous provider review (`provider-operations-verification-2026-10-19.md`) recorded unconfirmed supplier/contact/operating details, Vercel Hobby commercial-hosting limitations, no team log drain, and incomplete provider/log/restore evidence. This revision does not turn those findings into approvals. Public provider DPAs may be incorporated through existing agreements; a bespoke signature is not universally necessary. Verify the actual contracting party, plan, scope and applicable transfer annexes rather than inventing a signed agreement.

The customer DPA in `ca-data-processing-addendum-draft.md` is review material only. It is not incorporated in public Terms or marked executed. No agreement with a regulator/provider/customer was accepted and no regulatory application was submitted.

Before a paid EU consumer launch, complete the applicable electronic withdrawal function, durable receipt and early-performance flow; a general support link alone is not represented as meeting every 2026 national implementation requirement. Keep the foreign-currency checkout gate until provider approval and a configured catalogue exist. Do not label the product “compliant with all international laws”.

## Primary sources checked

- DPDP Rules Gazette: https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf
- IT Act: https://www.indiacode.nic.in/bitstream/123456789/13116/1/it_act_2000_updated.pdf
- MeitY SPDI index: https://www.meity.gov.in/content/sensitive-personal-data-or-information-rules-2011 (current page body unavailable; do not treat it as a refreshed consolidated rule text).
- CERT-In directions: https://www.cert-in.org.in/PDF/CERT-In_Directions_70B_28.04.2022.pdf
- RBI AA Directions, 2025: https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12936
- EDPB territorial scope: https://www.edpb.europa.eu/documents/guideline/guidelines-32018-on-the-territorial-scope-of-the-gdpr-article-3-version-adopted_en
- EDPB controller/processor guidance: https://www.edpb.europa.eu/system/files/2023-10/EDPB_guidelines_202007_controllerprocessor_final_en.pdf
- EDPB transfer guidance: https://www.edpb.europa.eu/sme/be-compliant/international-data-transfers_en
- UK transfer clauses: https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/international-transfers/appropriate-safeguards/what-are-standard-data-protection-clauses-the-uk-idta-and-the-addendum/
- FTC Safeguards: https://www.ftc.gov/business-guidance/resources/ftc-safeguards-rule-what-your-business-needs-know
- FTC data-processor scope: https://www.ftc.gov/business-guidance/blog/2020/12/better-safeguard-sorry
- California rights/scope: https://oag.ca.gov/privacy/ccpa
- CPPA inflation-adjusted thresholds: https://privacy.ca.gov/2024/12/california-privacy-protection-agency-announces-2025-increases-for-ccpa-fines-and-penalties/
- CPPA current regulations: https://cppa.ca.gov/regulations/ccpa_updates.html
- UAE official overview: https://u.ae/en/about-the-uae/digital-uae/data/data-protection-laws
- UK distance contracts: https://www.gov.uk/online-and-distance-selling-for-businesses/online-selling

## Verification

Record the exact source commit, build, database version and browser observations in the release PR. Checks cover acceptance security, public links/canonical metadata, provider disclosures, existing request boundaries and rendered layouts. They do not verify a staffed legal function, executed agreements, every bank layout, every mobile device or every international law.
