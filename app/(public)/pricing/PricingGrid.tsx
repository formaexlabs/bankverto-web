"use client";
import { useState } from "react";
import { motion } from "framer-motion";
import { SPRING_MICRO } from "@/lib/motion";
import CapsuleButton from "@/app/components/caldera/CapsuleButton";
import type { CatalogPackRow, CatalogPlanRow } from "@/lib/billing-catalog";

type DisplayPlan = {
  code: string;
  annualCode: string;
  name: string;
  badge?: string | null;
  inrMonthly: number;
  inrYearly: number;
  hasMonthlyRzpPlan: boolean;
  hasAnnualRzpPlan: boolean;
  summary: string;
  featured?: "orange" | "violet";
  features: string[];
};

const PLAN_SUMMARIES: Record<string, string> = {
  personal_free: "Trying Bankverto on 1–2 recent statements.",
  personal_plus: "Salaried professionals tracking monthly spend & subscriptions.",
  personal_pro: "Freelancers, founders & multi-account households needing cash-flow reports & yearly packs.",
  ca_free: "Trying Bankverto on a single client folder.",
  ca_solo: "Solo CA or tax consultant managing up to 15 active clients.",
  ca_practice: "Growing CA practice handling full-year books & GST/ITR reviews.",
  ca_firm: "High-volume CA firm converting multi-bank yearly statements.",
};

function buildHighlights(row: CatalogPlanRow): string[] {
  const baseCode = row.code.replace(/_annual$/, "");
  const out: string[] = [];
  if (row.family === "personal") {
    if (row.page_limit !== null) out.push(`${row.page_limit.toLocaleString("en-IN")} pages / month`);
    if (row.upload_limit !== null) out.push(`${row.upload_limit.toLocaleString("en-IN")} uploads / month`);
    if (row.account_limit !== null) {
      out.push(row.account_limit === 1 ? "1 bank account tracked" : `Up to ${row.account_limit} bank accounts`);
    }
    if (baseCode === "personal_free") {
      out.push("View top 3 detected subscriptions");
      out.push("Clean CSV export");
    } else if (baseCode === "personal_plus") {
      out.push("Unlimited subscriptions, with Stop tracking and cancellation steps");
      out.push("CSV + Formatted Excel (.xlsx)");
    } else {
      out.push("Cash-flow reports, JSON & scheduled exports");
      out.push("CSV + Formatted Excel (.xlsx)");
    }
    return out;
  }

  if (row.client_limit !== null) {
    out.push(
      row.client_limit === 1
        ? "1 active client"
        : `Up to ${row.client_limit.toLocaleString("en-IN")} active clients`,
    );
  }
  if (row.page_limit !== null) out.push(`${row.page_limit.toLocaleString("en-IN")} pages / month`);
  if (row.upload_limit !== null) out.push(`${row.upload_limit.toLocaleString("en-IN")} uploads / month`);
  if (baseCode === "ca_free") {
    out.push("Basic review, provenance & reconciliation");
    out.push("Clean CSV export");
  } else if (baseCode === "ca_solo") {
    out.push("Multi-bank / OD account registry & Tally Chart of Accounts validation");
    out.push("TallyPrime XML, Excel & JSON exports + Client narration rules");
  } else if (baseCode === "ca_practice") {
    out.push("Multi-line Split Vouchers + Cross-bank Contra auto-pairing");
    out.push("Client Suspense Excel Query & Reply Round-Trip");
  } else {
    out.push("Firm review sign-off / locking");
    out.push("Scheduled exports & highest-priority processing");
    out.push("Need >200 clients? Contact us");
  }
  return out;
}

function buildDisplayPlans(rows: CatalogPlanRow[], family: "personal" | "ca"): DisplayPlan[] {
  const familyRows = rows.filter((r) => r.family === family && r.billing_interval !== "custom");
  const byCode = new Map<string, CatalogPlanRow>();
  for (const r of familyRows) byCode.set(r.code, r);
  const monthlyRows = familyRows
    .filter((r) => r.billing_interval === "monthly")
    .sort((a, b) => a.sort_order - b.sort_order);

  return monthlyRows.map((m) => {
    const annual = byCode.get(`${m.code}_annual`);
    const featured = m.code === "personal_plus" ? "orange" : m.code === "ca_practice" ? "violet" : undefined;
    return {
      code: m.code,
      annualCode: annual?.code ?? m.code,
      name: m.name,
      badge: m.badge ?? (featured ? "Most Popular" : null),
      inrMonthly: m.amount_inr_paise !== null ? Math.round(m.amount_inr_paise / 100) : 0,
      inrYearly: annual?.amount_inr_paise !== null && annual?.amount_inr_paise !== undefined
        ? Math.round(annual.amount_inr_paise / 100)
        : 0,
      hasMonthlyRzpPlan: Boolean(m.razorpay_plan_id),
      hasAnnualRzpPlan: Boolean(annual?.razorpay_plan_id),
      summary: PLAN_SUMMARIES[m.code] ?? "Isolated workspace statement processing.",
      featured,
      features: buildHighlights(m),
    };
  });
}

function formatPackRate(amountPaise: number, pages: number): string {
  if (!Number.isFinite(amountPaise) || !Number.isFinite(pages) || pages <= 0) return "";
  return `₹${(amountPaise / 100 / pages).toFixed(2)} / page`;
}

export default function PricingGrid({
  initialPlans = [],
  initialPacks = [],
  catalogError = false,
  isSignedIn = false,
  initialUsdAvailable = false,
  initialReadinessReady = true,
}: {
  initialPlans?: CatalogPlanRow[];
  initialPacks?: CatalogPackRow[];
  catalogError?: boolean;
  isSignedIn?: boolean;
  initialUsdAvailable?: boolean;
  initialReadinessReady?: boolean;
}) {
  const [family, setFamily] = useState<"personal" | "ca">("personal");
  const [interval, setInterval] = useState<"monthly" | "yearly">("monthly");
  const readinessReady = initialReadinessReady;

  const formatPrice = (p: DisplayPlan) => {
    if (p.inrMonthly === 0) return "₹0";
    const val = interval === "yearly" ? p.inrYearly : p.inrMonthly;
    return `₹${val.toLocaleString("en-IN")}`;
  };

  const renderFamilySection = (tabFamily: "personal" | "ca") => {
    const isVisible = family === tabFamily;
    const plans = buildDisplayPlans(initialPlans, tabFamily);
    const familyPacks = initialPacks
      .filter((p) => p.active && p.workspace_type === tabFamily)
      .sort((a, b) => a.sort_order - b.sort_order);
    const paygHref = tabFamily === "ca"
      ? (isSignedIn ? "/ca/upgrade" : "/login?next=%2Fca%2Fupgrade")
      : (isSignedIn ? "/upgrade" : "/login?next=%2Fupgrade");

    return (
      <div
        key={tabFamily}
        data-pricing-family={tabFamily}
        hidden={!isVisible}
        aria-hidden={!isVisible}
        style={isVisible ? undefined : { display: "none" }}
      >
        {tabFamily === "ca" && interval === "yearly" && (
          <p className="pg-upi-notice">
            Annual plans above ₹15,000 are not eligible for UPI AutoPay, and recurring card charges above ₹15,000 typically require authentication (AFA) at renewal unless paid via another supported mandate.
          </p>
        )}

        {/* 3 Plan Cards */}
        <div className="pg-grid">
          {plans.map((plan) => {
            const isOrange = plan.featured === "orange";
            const isViolet = plan.featured === "violet";
            const panelClass = isOrange
              ? "caldera-panel-orange pg-card pg-card-featured"
              : isViolet
                ? "caldera-panel-violet pg-card pg-card-featured"
                : "caldera-panel-cream pg-card";
            const isReversed = isOrange || isViolet;
            const isFree = plan.inrMonthly === 0;
            const targetCode = interval === "yearly" ? plan.annualCode : plan.code;
            const rzpReady = isFree || (interval === "yearly" ? plan.hasAnnualRzpPlan : plan.hasMonthlyRzpPlan);

            return (
              <motion.div
                key={plan.code}
                whileHover={{ y: -2 }}
                transition={SPRING_MICRO}
                className={panelClass}
              >
                <div>
                  <div className="pg-card-head">
                    <h2 className="display-font pg-card-title">{plan.name}</h2>
                    {plan.badge && (
                      <span className="caldera-chip-lemon">{plan.badge}</span>
                    )}
                  </div>

                  <div className="pg-price-row">
                    <span className="caldera-proof-number tabular-nums">{formatPrice(plan)}</span>
                    <span className="pg-price-unit">
                      {isFree ? "/ forever" : interval === "yearly" ? "/ year" : "/ month"}
                    </span>
                  </div>

                  <p className="pg-summary">{plan.summary}</p>

                  <ul className="pg-features">
                    {plan.features.map((feat) => (
                      <li key={feat} className="pg-feature">
                        {feat}
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  {rzpReady ? (
                    <CapsuleButton
                      href={isSignedIn
                        ? (tabFamily === "ca" ? "/ca/upgrade" : "/upgrade")
                        : `/signup?plan=${targetCode}`}
                      variant={isReversed ? "paper" : "primary"}
                      className="w-full"
                    >
                      {isFree ? "Start Free" : `Choose ${plan.name}`}
                    </CapsuleButton>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className={`capsule-btn w-full ${isReversed ? "capsule-paper" : "capsule-secondary"}`}
                    >
                      Checkout updating
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Workspace-Scoped PAYG Packs Strip (Personal & CA) */}
        {familyPacks.length > 0 && (
          <div className="caldera-panel-cream pg-payg">
            <div>
              <div className="pg-payg-label">
                One-time extra page packs (12-month validity · Available on Personal &amp; CA plans, including Free · Deducted after monthly quota, FIFO by earliest expiry)
              </div>
              <div className="pg-payg-grid">
                {familyPacks.map((pack) => (
                  <div key={pack.code} className="pg-payg-card">
                    <div className="pg-payg-pages">{pack.pages.toLocaleString("en-IN")} Pages</div>
                    <div className="display-font tabular-nums pg-payg-price">
                      ₹{Math.round(pack.amount_inr_paise / 100).toLocaleString("en-IN")}
                    </div>
                    <div className="pg-payg-rate tabular-nums">{formatPackRate(pack.amount_inr_paise, pack.pages)}</div>
                    <div style={{ marginTop: 12 }}>
                      <CapsuleButton href={paygHref} variant="outline" className="w-full">
                        {isSignedIn ? "Buy in workspace" : "Sign in to buy"}
                      </CapsuleButton>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="pricing-system">
      {/* Controls */}
      <div className="pg-controls">
        {/* Workspace Toggle */}
        <div className="pg-segment" role="group" aria-label="Workspace type">
          {(
            [
              ["personal", "For Individuals"],
              ["ca", "For Chartered Accountants"],
            ] as const
          ).map(([id, label]) => {
            const active = family === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => setFamily(id)}
                className={`pg-seg-btn${active ? " is-active" : ""}`}
              >
                {active && (
                  <motion.span
                    layoutId="pricing-workspace-pill"
                    transition={SPRING_MICRO}
                    className="pg-seg-pill"
                  />
                )}
                <span className="pg-seg-label">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Interval Toggle */}
        <div className="pg-segment" role="group" aria-label="Billing interval">
          {(
            [
              ["monthly", "Monthly"],
              ["yearly", "Annual (2 Months Free)"],
            ] as const
          ).map(([id, label]) => {
            const active = interval === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => setInterval(id)}
                className={`pg-seg-btn${active ? " is-active-orange" : ""}`}
              >
                {active && (
                  <motion.span
                    layoutId="pricing-interval-pill"
                    transition={SPRING_MICRO}
                    className="pg-seg-pill pg-seg-pill--orange"
                  />
                )}
                <span className="pg-seg-label">{label}</span>
              </button>
            );
          })}
        </div>

        <span className="pg-currency-note muted">
          Prices in INR{initialUsdAvailable ? " (other currencies at checkout)" : ""}
        </span>
      </div>

      {catalogError && (
        <div className="status warn pg-readiness-note" role="alert">
          Live pricing could not load right now. Please refresh shortly.
        </div>
      )}

      {!readinessReady && !catalogError && (
        <div className="status warn pg-readiness-note" role="status">
          Live checkout is temporarily unavailable while billing configuration completes.
        </div>
      )}

      {renderFamilySection("personal")}
      {renderFamilySection("ca")}
    </div>
  );
}
