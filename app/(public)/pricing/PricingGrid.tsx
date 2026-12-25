"use client";
import { useState } from "react";
import { motion } from "framer-motion";
import { SPRING_MICRO } from "@/lib/motion";
import CapsuleButton from "@/app/components/caldera/CapsuleButton";

type PlanItem = {
  code: string;
  name: string;
  badge?: string;
  inrMonthly: number;
  inrYearly: number;
  usdMonthly: number;
  summary: string;
  featured?: "orange" | "violet";
  features: string[];
};

const PERSONAL_PLANS: PlanItem[] = [
  {
    code: "personal_free",
    name: "Free",
    inrMonthly: 0,
    inrYearly: 0,
    usdMonthly: 0,
    summary: "Trying Bankverto on 1–2 recent statements.",
    features: [
      "15 pages / month",
      "2 uploads / month",
      "1 bank account tracked",
      "View top 3 detected subscriptions",
      "Clean CSV & Excel export",
    ],
  },
  {
    code: "personal_plus",
    name: "Personal Plus",
    badge: "Most Popular",
    inrMonthly: 199,
    inrYearly: 1990,
    usdMonthly: 5,
    summary: "Salaried professionals tracking monthly spend & subscriptions.",
    featured: "orange",
    features: [
      "150 pages / month",
      "20 uploads / month",
      "Up to 4 bank accounts",
      "Unlimited subscriptions, with Stop tracking and cancellation steps",
      "CSV + Formatted Excel (.xlsx)",
    ],
  },
  {
    code: "personal_pro",
    name: "Personal Pro",
    inrMonthly: 349,
    inrYearly: 3490,
    usdMonthly: 12,
    summary: "Freelancers, founders & multi-account households needing yearly packs.",
    features: [
      "500 pages / month",
      "40 uploads / month",
      "Unlimited bank accounts",
      "Unlimited subscriptions, with Stop tracking and cancellation steps",
      "CSV + Formatted Excel (.xlsx)",
    ],
  },
];

const CA_PLANS: PlanItem[] = [
  {
    code: "ca_solo",
    name: "CA Solo",
    inrMonthly: 699,
    inrYearly: 6990,
    usdMonthly: 19,
    summary: "Solo CA or tax consultant managing up to 25 active clients.",
    features: [
      "Up to 25 active clients",
      "600 pages / month",
      "50 uploads / month",
      "Multi-bank / OD account registry & Tally Chart of Accounts validation",
      "TallyPrime XML & Excel exports + Client narration rules",
    ],
  },
  {
    code: "ca_practice",
    name: "CA Practice",
    badge: "Most Popular",
    inrMonthly: 1799,
    inrYearly: 17990,
    usdMonthly: 49,
    summary: "Growing CA practice handling full-year books & GST/ITR audits.",
    featured: "violet",
    features: [
      "Up to 100 active clients",
      "2,000 pages / month",
      "200 uploads / month",
      "Multi-line Split Vouchers (GST, TDS, Loan EMIs) + Cross-bank Contra auto-pairing",
      "Client Suspense Excel Query & Reply Round-Trip",
    ],
  },
  {
    code: "ca_firm",
    name: "CA Firm",
    inrMonthly: 3999,
    inrYearly: 39990,
    usdMonthly: 99,
    summary: "High-volume CA firm converting multi-bank yearly statements.",
    features: [
      "Unlimited active clients",
      "5,000 pages / month",
      "600 uploads / month",
      "Invoice matching & Tally <BILLALLOCATIONS.LIST> export",
      "Practice review workflows, scheduled exports & PAYG top-ups",
    ],
  },
];

const PAYG_PACKS = [
  { code: "pages_500", pages: "500 Pages", price: "₹750", rate: "₹1.50 / page" },
  { code: "pages_2000", pages: "2,000 Pages", price: "₹2,400", rate: "₹1.20 / page · Save 20%" },
  { code: "pages_5000", pages: "5,000 Pages", price: "₹4,500", rate: "₹0.90 / page · Save 40%" },
];

export default function PricingGrid({
  initialUsdAvailable = false,
  initialReadinessReady = true,
}: {
  initialUsdAvailable?: boolean;
  initialReadinessReady?: boolean;
}) {
  const [family, setFamily] = useState<"personal" | "ca">("personal");
  const [interval, setInterval] = useState<"monthly" | "yearly">("monthly");
  const [currency, setCurrency] = useState<"INR" | "USD">("INR");
  const usdAvailable = initialUsdAvailable;
  const readinessReady = initialReadinessReady;

  const plans = family === "personal" ? PERSONAL_PLANS : CA_PLANS;

  const formatPrice = (p: PlanItem) => {
    if (currency === "USD") {
      if (p.usdMonthly === 0) return "$0";
      return interval === "yearly" ? `$${p.usdMonthly * 10}` : `$${p.usdMonthly}`;
    }
    if (p.inrMonthly === 0) return "₹0";
    const val = interval === "yearly" ? p.inrYearly : p.inrMonthly;
    return `₹${val.toLocaleString("en-IN")}`;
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

        {/* Currency Switch */}
        <button
          type="button"
          disabled={!usdAvailable}
          title={usdAvailable ? "Switch billing currency" : "USD pricing is currently unavailable"}
          onClick={() => usdAvailable && setCurrency((c) => (c === "INR" ? "USD" : "INR"))}
          className="capsule-btn capsule-outline pg-currency-btn"
        >
          Currency: {currency}
        </button>
      </div>

      {!readinessReady && (
        <div className="status warn pg-readiness-note" role="status">
          Live checkout is temporarily unavailable while billing configuration completes.
        </div>
      )}

      {/* 3 Plan Cards */}
      {family === "ca" && interval === "yearly" && currency === "INR" && (
        <p className="pg-upi-notice">
          Annual plans above ₹15,000 (CA Practice at ₹17,990/yr and CA Firm at ₹39,990/yr) are not eligible for UPI AutoPay; use a card or other supported mandate at checkout.
        </p>
      )}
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
                    {plan.inrMonthly === 0 ? "/ forever" : interval === "yearly" ? "/ year" : "/ month"}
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
                <CapsuleButton
                  href={`/signup?plan=${plan.code}`}
                  variant={isReversed ? "paper" : "primary"}
                  className="w-full"
                >
                  {plan.inrMonthly === 0 ? "Start Free" : `Choose ${plan.name}`}
                </CapsuleButton>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* 3 PAYG Packs Strip */}
      {family === "ca" && (
        <div className="caldera-panel-cream pg-payg">
          <div>
            <div className="pg-payg-label">
              Seasonal audit and ITR PAYG page packs (12-month validity for paid CA tiers)
            </div>
            <div className="pg-payg-grid">
              {PAYG_PACKS.map((pack) => (
                <div key={pack.code} className="pg-payg-card">
                  <div className="pg-payg-pages">{pack.pages}</div>
                  <div className="display-font tabular-nums pg-payg-price">
                    {pack.price}
                  </div>
                  <div className="pg-payg-rate tabular-nums">{pack.rate}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
