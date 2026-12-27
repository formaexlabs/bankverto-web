# Workspace Showcase Media Checklist

Status: **No workspace screenshots or videos currently exist in `public/`.** Both `/personal` and `/ca` use crisp, coded interactive UI demos with zero broken `<img>` tags and zero placeholder boxes.

Use this checklist when capturing real anonymized WebP screenshots or short muted `.mp4`/`.webm` recordings from a seeded demo account (never real customer PII or real bank account numbers).

---

## Global Rules & Anonymization

- Use fictional names only (e.g., `Aarav Mehta`, `Shree Ganesh Traders`).
- Mask all account numbers (e.g., `XXXX-4821`, `HDFC Bank - 0423`, `ICICI OD - 7710`).
- Strip emails, phone numbers, real IFSC/GSTIN/PAN values, and real statement headers.
- Capture **both Light and Dark themes** (`1440×900` desktop @ `2x`, `390×844` mobile @ `2x`).
- Export screenshots as **WebP** (`quality: 82–88`, target `<= 120 KB` desktop, `<= 60 KB` mobile).
- Keep optional demo videos **6–12 seconds**, muted, no audio track, `H.264 .mp4` (and optional `.webm`), target `<= 1.2 MB`.

---

## Personal Finance Workspace (`/personal`)

Save under `public/showcase/personal/`:

| File | Type | Dimensions / Duration | What to Capture |
| :--- | :--- | :--- | :--- |
| `hero-overview.webp` | Screenshot | `1280×800` | Personal Overview with cash flow summary, category breakdown, and clean masked account chips |
| `narration-clean.webp` | Screenshot | `1280×800` | Transactions table showing plain-English merchant descriptions alongside raw UPI/NEFT/NACH tooltips |
| `accounts-split.webp` | Screenshot | `1280×800` | Accounts view showing separate Savings, Current, and Credit Card closing balances |
| `subscriptions-revoke.webp` | Screenshot | `1280×800` | Subscriptions page showing UPI AutoPay / NACH mandate detection and cancel instructions |
| `flow-upload-to-export.mp4` | Video (optional) | `1280×720`, 8–10s, muted | Uploading a demo PDF → unlocking inline → viewing verified balance math → exporting Excel |
| `flow-upload-to-export-poster.webp` | Poster | `1280×720` | First clean frame of `flow-upload-to-export.mp4` |

---

## CA Workspace (`/ca`)

Save under `public/showcase/ca/`:

| File | Type | Dimensions / Duration | What to Capture |
| :--- | :--- | :--- | :--- |
| `hero-clients.webp` | Screenshot | `1280×800` | CA Clients list with masked demo clients and 12-month Apr–Mar FY continuity strip |
| `fy-strip-detail.webp` | Screenshot | `1280×800` | Client FY coverage grid with covered months and one missing month highlighted |
| `tally-masters-split.webp` | Screenshot | `1280×800` | Tally Setup / Reconciliation view showing Bank Charges + GST split or cross-bank Contra pair |
| `export-tally-xml.webp` | Screenshot | `1280×800` | Export dialog showing TallyPrime XML, Clean Excel, and Suspense Query Sheet options |
| `flow-ca-workflow.mp4` | Video (optional) | `1280×720`, 10–12s, muted | Client FY strip → opening needs-review queue → confirming a split → downloading TallyPrime XML |
| `flow-ca-workflow-poster.webp` | Poster | `1280×720` | First clean frame of `flow-ca-workflow.mp4` |

---

## Drop-In Embed Patterns

### Local WebP screenshot (`next/image`)
```tsx
import Image from "next/image";

<Image
  src="/showcase/personal/hero-overview.webp"
  alt="Bankverto Personal Finance overview showing cash flow and categorized transactions"
  width={1280}
  height={800}
  sizes="(max-width: 1024px) 100vw, 640px"
  style={{ width: "100%", height: "auto", borderRadius: 16 }}
/>
```

### Local muted looping clip (`<video>`)
```tsx
<video
  playsInline
  muted
  loop
  preload="none"
  poster="/showcase/ca/flow-ca-workflow-poster.webp"
  width={1280}
  height={720}
  style={{ width: "100%", height: "auto", borderRadius: 16 }}
>
  <source src="/showcase/ca/flow-ca-workflow.webm" type="video/webm" />
  <source src="/showcase/ca/flow-ca-workflow.mp4" type="video/mp4" />
</video>
```

---

## `proxy.ts` / `lib/security-policy.ts` CSP Notes

Checked on `ec6aed61`:
- **`img-src`**: `'self' data: blob: <supabase> <storage> https://*.razorpay.com` — local WebP files in `public/showcase/...` work immediately with **no CSP changes**.
- **`media-src`**: Not explicitly set, so it inherits `default-src 'self'` — local `.mp4` / `.webm` files in `public/showcase/...` work immediately with **no CSP changes**.
- **`frame-src`**: `'self' blob: <supabase> <storage> https://*.razorpay.com` — external **YouTube / Vimeo iframes are blocked** unless you later add `https://www.youtube-nocookie.com` explicitly in `lib/security-policy.ts`. Prefer local muted `.mp4`/`.webm` clips for faster load, zero third-party cookies, and no CSP expansion.
