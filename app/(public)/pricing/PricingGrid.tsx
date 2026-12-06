"use client";
import { useState } from "react";
import { motion } from "framer-motion";
import { TACTILE_SPRING } from "@/lib/motion";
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
      "10 pages max per file",
      "1 bank account tracked",
      "View top 3 detected subscriptions",
      "Clean CSV export",
    ],
  },
  {
    code: "personal_plus",
    name: "Personal Plus",
    badge: "Most Popular",
    inrMonthly: 199,
    inrYearly: 1999,
    usdMonthly: 5,
    summary: "Salaried professionals tracking monthly spend & subscriptions.",
    featured: "orange",
    features: [
      "150 pages / month",
      "60 pages max per file",
      "Up to 4 bank accounts",
      "Unlimited subscriptions + 1-click Revoke & Cancel Guide",
      "CSV + Formatted Excel (.xlsx)",
    ],
  },
  {
    code: "personal_pro",
    name: "Personal Pro",
    inrMonthly: 399,
    inrYearly: 3999,
    usdMonthly: 12,
    summary: "Freelancers, founders & multi-account households needing yearly packs.",
    features: [
      "500 pages / month",
      "300 pages max per file",
      "Unlimited bank accounts",
      "Unlimited subscriptions + renewal & spend leakage summary",
      "CSV + Multi-Tab Excel + ITR Summary Pack",
    ],
  },
];

const CA_PLANS: PlanItem[] = [
  {
    code: "ca_solo",
    name: "CA Starter",
    inrMonthly: 999,
    inrYearly: 9990,
    usdMonthly: 19,
    summary: "Solo CA or tax consultant managing 10–25 active clients.",
    features: [
      "Up to 25 active clients",
      "600 pages / month (~₹1.66/pg)",
      "200 pages max per PDF",
      "12-mo Apr–Mar strip + WhatsApp reminder + PDF proof",
      "Tally Masters + Rules + TallyPrime XLSX & Query Sheet",
    ],
  },
  {
    code: "ca_practice",
    name: "CA Practice",
    badge: "Most Popular",
    inrMonthly: 2499,
    inrYearly: 24990,
    usdMonthly: 49,
    summary: "Growing CA practice handling full-year books & GST/ITR audits.",
    featured: "violet",
    features: [
      "Up to 100 active clients",
      "2,000 pages / month (~₹1.25/pg)",
      "500 pages max per PDF",
      "Balance-break auto-highlighting + PDF snippet proof",
      "Full Tally Suite + Invoice/GSTR-2B Matching",
    ],
  },
  {
    code: "ca_firm",
    name: "CA Firm",
    inrMonthly: 4999,
    inrYearly: 49990,
    usdMonthly: 99,
    summary: "High-volume CA firm converting multi-bank yearly statements.",
    features: [
      "Unlimited active clients",
      "5,000 pages / month (~₹1.00/pg)",
      "500 pages max per PDF",
      "Priority AI extraction queue + balance-break highlighting",
      "Full Tally Suite + PAYG overage at ₹0.90–₹1.50/pg",
    ],
  },
];

const PAYG_PACKS = [
  { code: "pages_500", pages: "500 Pages", price: "₹750", rate: "₹1.50 / page" },
  { code: "pages_2000", pages: "2,000 Pages", price: "₹2,400", rate: "₹1.20 / page · Save 20%" },
  { code: "pages_5000", pages: "5,000 Pages", price: "₹4,500", rate: "₹0.90 / page · Save 40%" },
];

export default function PricingGrid() {
  const [family, setFamily] = useState<"personal" | "ca">("personal");
  const [interval, setInterval] = useState<"monthly" | "yearly">("monthly");
  const [currency, setCurrency] = useState<"INR" | "USD">("INR");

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
    <div>
      {/* Controls */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          alignItems: "center",
          gap: 16,
          marginBottom: 48,
        }}
      >
        {/* Workspace Toggle */}
        <div
          style={{
            background: "var(--color-panel)",
            borderRadius: 9999,
            padding: 5,
            display: "inline-flex",
            gap: 4,
            border: "var(--border-hairline)",
            boxShadow: "var(--shadow-low)",
          }}
        >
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
                onClick={() => setFamily(id)}
                style={{
                  position: "relative",
                  border: "none",
                  background: "transparent",
                  padding: "10px 20px",
                  borderRadius: 800,
                  fontWeight: 600,
                  fontSize: 15,
                  cursor: "pointer",
                  color: active ? "var(--color-paper)" : "var(--color-ink)",
                }}
              >
                {active && (
                  <motion.span
                    layoutId="pricing-workspace-pill"
                    transition={TACTILE_SPRING}
                    style={{
                      position: "absolute",
                      inset: 0,
                      borderRadius: 800,
                      background: "var(--color-ink)",
                      zIndex: 0,
                    }}
                  />
                )}
                <span style={{ position: "relative", zIndex: 1 }}>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Interval Toggle */}
        <div
          style={{
            background: "var(--color-panel)",
            borderRadius: 9999,
            padding: 5,
            display: "inline-flex",
            gap: 4,
            border: "var(--border-hairline)",
            boxShadow: "var(--shadow-low)",
          }}
        >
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
                onClick={() => setInterval(id)}
                style={{
                  position: "relative",
                  border: "none",
                  background: "transparent",
                  padding: "10px 18px",
                  borderRadius: 800,
                  fontWeight: 600,
                  fontSize: 14,
                  cursor: "pointer",
                  color: active ? "var(--color-paper)" : "var(--color-ink)",
                }}
              >
                {active && (
                  <motion.span
                    layoutId="pricing-interval-pill"
                    transition={TACTILE_SPRING}
                    style={{
                      position: "absolute",
                      inset: 0,
                      borderRadius: 800,
                      background: "var(--color-orange)",
                      zIndex: 0,
                    }}
                  />
                )}
                <span style={{ position: "relative", zIndex: 1 }}>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Currency Switch */}
        <button
          type="button"
          onClick={() => setCurrency((c) => (c === "INR" ? "USD" : "INR"))}
          className="capsule-btn capsule-outline"
          style={{ height: 44, padding: "8px 18px", fontSize: 14 }}
        >
          Currency: {currency}
        </button>
      </div>

      {/* 3 Plan Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))",
          gap: 16,
          alignItems: "stretch",
        }}
      >
        {plans.map((plan) => {
          const isOrange = plan.featured === "orange";
          const isViolet = plan.featured === "violet";
          const panelClass = isOrange
            ? "caldera-panel-orange"
            : isViolet
              ? "caldera-panel-violet"
              : "caldera-panel-cream";
          const isReversed = isOrange || isViolet;

          return (
            <motion.div
              key={plan.code}
              whileHover={{ y: -5 }}
              transition={TACTILE_SPRING}
              className={panelClass}
              style={{
                padding: 36,
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: 28,
              }}
            >
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                  <h2 className="display-font" style={{ fontSize: 36, lineHeight: 1, margin: 0 }}>
                    {plan.name}
                  </h2>
                  {plan.badge && (
                    <span className="caldera-chip-lemon">{plan.badge}</span>
                  )}
                </div>

                <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginBottom: 12 }}>
                  <span className="caldera-proof-number tabular-nums">{formatPrice(plan)}</span>
                  <span style={{ fontSize: 15, opacity: 0.85 }}>
                    {plan.inrMonthly === 0 ? "/ forever" : interval === "yearly" ? "/ year" : "/ month"}
                  </span>
                </div>

                <p style={{ margin: "0 0 24px", fontSize: 15, opacity: isReversed ? 0.92 : 0.8 }}>
                  {plan.summary}
                </p>

                <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                  {plan.features.map((feat) => (
                    <li
                      key={feat}
                      style={{
                        padding: "10px 0",
                        borderTop: `1.5px dotted ${isReversed ? "rgba(247,246,242,0.45)" : "rgba(7,6,7,0.25)"}`,
                        fontSize: 15,
                      }}
                    >
                      {feat}
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <CapsuleButton
                  href={family === "ca" ? `/signup?plan=${plan.code}` : `/signup?plan=${plan.code}`}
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

      {/* CA Free Trial + 3 PAYG Packs Strip */}
      {family === "ca" && (
        <div
          className="caldera-panel-cream"
          style={{
            marginTop: 24,
            padding: 28,
            display: "flex",
            flexDirection: "column",
            gap: 20,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" }}>
            <div>
              <span className="caldera-chip-lemon" style={{ marginBottom: 10 }}>
                CA Free Trial · ₹0
              </span>
              <h3 className="caldera-compact-heading" style={{ marginBottom: 8 }}>
                Evaluate With 25 Trial Pages
              </h3>
              <p style={{ margin: 0, fontSize: 15, color: "var(--color-muted)", maxWidth: "56ch" }}>
                Test 12 month Apr to Mar continuity, split-screen PDF proof, and TallyPrime XML on up to 2 clients before subscribing.
              </p>
            </div>
          </div>

          <hr className="dotted-rule" />

          <div>
            <div style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 12, color: "var(--color-muted)" }}>
              Seasonal Audit &amp; ITR PAYG Page Packs (12 Month Validity for Paid CA Tiers)
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
                gap: 12,
              }}
            >
              {PAYG_PACKS.map((pack) => (
                <div
                  key={pack.code}
                  style={{
                    background: "#ffffff",
                    borderRadius: 16,
                    padding: 16,
                    border: "var(--border-hairline)",
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{pack.pages}</div>
                  <div className="display-font" style={{ fontSize: 32, lineHeight: 1.1, color: "var(--color-orange)", marginTop: 4 }}>
                    {pack.price}
                  </div>
                  <div style={{ fontSize: 13, color: "var(--color-muted)" }}>{pack.rate}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
