<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/bankverto-logo-reversed.svg">
  <img src="public/bankverto-logo.svg" alt="Bankverto" width="240">
</picture>

### Bank statements, turned into clean books.

Convert PDFs, scanned images, and bank exports into verified, review-ready records for **Personal Finance** and **Chartered Accountant** workspaces — with row-by-row balance math checks, zero-data-retention AI extraction, and automatic source-file deletion after save.

<br>

[Website](https://bankverto.com) &nbsp;·&nbsp; [Pricing](https://bankverto.com/pricing) &nbsp;·&nbsp; [Security](https://bankverto.com/security) &nbsp;·&nbsp; [Privacy](https://bankverto.com/privacy)

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero.png">
  <img src="docs/assets/hero-light.png" alt="Bankverto — Bank statements, turned into clean books" width="100%">
</picture>

</div>

---

## Why Bankverto

Bankverto reads digital PDFs, scanned images, password-protected PDFs, CSV, Excel (`.xlsx`/`.xls`), OFX, XML, and MT940 files using layout-free extraction — built for Indian and international bank statements without brittle bank-specific templates.

- **Verified row math:** On every extracted page, Bankverto checks the previous running balance plus credits minus debits against the current row balance and flags mismatches in the review queue before export.
- **Plain-English narration cleanup:** Turns cryptic UPI, NEFT, NACH, and bank narrations into clear, categorized transaction records.
- **Zero raw files kept:** Original statements enter encrypted private storage strictly for extraction, run under zero-data-retention AI inference (no model training), and are automatically deleted once the verified ledger checkpoint is saved.
- **Strictly isolated workspaces:** Personal finances and Chartered Accountant client books use separate tables, storage buckets, and quotas that never overlap.

---

## Two Isolated Workspaces

| Capability | Personal Finance | Chartered Accountants (CA) |
| --- | --- | --- |
| **Audience** | Individuals tracking bank & card statements | CA firms, tax practitioners & accounting teams |
| **Isolation** | Owner-scoped accounts, statements & ledgers | Separate client books, profiles & firm access controls |
| **Extraction** | PDFs, scans, password-protected PDFs, CSV, Excel, OFX, XML, MT940 | Bulk multi-client statements with layout-free extraction |
| **Categorization** | Indian merchant/narration cleanup & recurring subscriptions | Client-specific rules, invoice matching & reconciliation |
| **Exports** | Excel (`.xlsx`), CSV, JSON, OFX, QFX | Excel (`.xlsx`), CSV, JSON, OFX, QFX & **TallyPrime XML** |
| **Controls** | Balance verification & optional enhanced AI toggle | Contra auto-pairing, Tally company-name checks & DPA |

---

## Plans & Pay-As-You-Go Flexibility

Start free with **no overlap** between Personal and CA quotas:

- **Personal Free:** `10 pages/month` to track your own statements and recurring bills.
- **CA Free:** `10 pages/month` for `1 active client` to evaluate the multi-client workspace.
- **One-time 12-month extra page packs:** Available on both **Personal and CA plans (including Free)** with FIFO deduction after your monthly quota is used.

View current monthly/annual plans, page packs, and USD/INR availability at **[bankverto.com/pricing](https://bankverto.com/pricing)**.

<br>

![Bankverto pricing — Personal plans and one-time 12-month extra page packs](docs/assets/pricing-overview.png)

---

## Privacy & Security

Bankverto is operated by **Formaexlabs** (Mumbai, Maharashtra, India) and is **DPDP Act 2023 aligned**:

- **Zero-data-retention AI inference:** Statement reading and narration cleanup run on Cloudflare Workers AI with storage disabled and zero model training.
- **Automatic source-file deletion:** Originals are removed after successful financial persistence; failed or abandoned uploads are cleaned up automatically within 24 hours.
- **Row-level isolation & strict access control:** Database policies isolate every Personal owner and every CA client. Administrative endpoints are restricted to single-admin verification.
- **Optional enhanced AI consent:** Off by default and controllable anytime under **Settings → Legal & privacy**.
- **Data Processing Addendum:** Available for CA firms at [bankverto.com/security](https://bankverto.com/security).

For vulnerability reporting and privacy requests, see [SECURITY.md](SECURITY.md) and [bankverto.com/privacy](https://bankverto.com/privacy).

<br>

![Bankverto Security & CA DPA overview — DPDP Act 2023 aligned](docs/assets/security-overview.png)

---

<details>
<summary><strong>Documentation &amp; Engineering</strong></summary>

<br>

**Guides & references**

- [Documentation index](docs/README.md) — engineering, operations, and runbooks
- [Product guide](PRODUCT.md) — surface modes and acceptance criteria
- [Design system](DESIGN.md) — interface, typography, and motion foundations
- [Database & migrations](database/README.md) — schema ownership, local replay, and verification

**Local development**

```bash
npm ci
npm run dev       # Start Next.js dev server
npm run prebuild  # Function count, migrations, typecheck, and lint
npm run build     # Production build
```

Copy `.env.example` to `.env.local` with a separate development Supabase project. Production secrets and keys live strictly in Vercel environment variables.

</details>

---

<div align="center">

**Support, Privacy & Grievance:** [support@bankverto.com](mailto:support@bankverto.com) &nbsp;·&nbsp; **Partnerships, CA Firms & Business Enquiries:** [business@bankverto.com](mailto:business@bankverto.com)

© 2026 Formaexlabs · Mumbai, Maharashtra, India

</div>
