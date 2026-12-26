"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Briefcase,
  Check,
  ChevronDown,
  Menu,
  User,
  X,
} from "lucide-react";
import CapsuleButton from "@/app/components/caldera/CapsuleButton";
import { BrandMark } from "@/app/components/Brand";
import { ThemeToggle } from "@/app/components/ThemeToggle";
import { SPRING_MICRO } from "@/lib/motion";

export type PublicHeaderSession =
  | { signedIn: false }
  | {
      signedIn: true;
      hasPersonal: boolean;
      caWorkspaceId: string | null;
      caCount: number;
    };

const PERSONAL_HIGHLIGHTS = [
  "Plain-English narrations for UPI, NEFT & NACH",
  "Separate Savings, Current & Credit Card tracking",
  "Recurring subscription detection & cancel steps",
] as const;

const CA_HIGHLIGHTS = [
  "12-month Apr–Mar FY continuity per client account",
  "Tally Masters import, splits & Contra pairing",
  "Balanced TallyPrime XML & Excel exports",
] as const;

const SHEET_SPRING = {
  type: "spring",
  visualDuration: 0.36,
  bounce: 0,
} as const;

export default function PublicHeader({
  session = { signedIn: false },
}: {
  session?: PublicHeaderSession;
}) {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [featuresOpen, setFeaturesOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Navigating closes both menus; compared during render rather than in an effect.
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setFeaturesOpen(false);
    setMobileOpen(false);
  }

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (e.target instanceof Node && !navRef.current?.contains(e.target)) {
        setFeaturesOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFeaturesOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const hasOpenOverlay = featuresOpen || mobileOpen;

  const headerClass = [
    "ph-bar",
    scrolled ? "is-scrolled" : "",
    hasOpenOverlay ? "is-overlay-open" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div ref={navRef} className="ph-wrap">
      <header className={headerClass}>
        <Link href="/" className="brand-lockup" aria-label="Bankverto home">
          <BrandMark />
          <span className={scrolled ? "brand-word ph-brand-word-scrolled" : "brand-word"}>
            Bankverto
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav aria-label="Primary navigation" className="hidden-mobile ph-nav">
          <button
            type="button"
            className="ph-nav-trigger"
            onClick={() => {
              setMobileOpen(false);
              setFeaturesOpen((v) => !v);
            }}
            aria-expanded={featuresOpen}
            aria-controls="public-features-popover"
          >
            <span>Features</span>
            <ChevronDown
              size={16}
              className={featuresOpen ? "ph-chevron is-open" : "ph-chevron"}
              aria-hidden="true"
            />
          </button>

          <Link
            href="/pricing"
            className={pathname === "/pricing" ? "ph-nav-link is-active" : "ph-nav-link"}
          >
            Pricing
          </Link>

          <Link
            href="/security"
            className={pathname === "/security" ? "ph-nav-link is-active" : "ph-nav-link"}
          >
            Security
          </Link>
        </nav>

        <div className="ph-actions">
          <ThemeToggle variant="public" />
          {session.signedIn ? (
            <CapsuleButton href="/workspaces?choose=1" variant="primary" className="hidden-mobile">
              Workspaces
            </CapsuleButton>
          ) : (
            <>
              <Link href="/login" className="hidden-mobile ph-login-link">
                Sign in
              </Link>
              <CapsuleButton href="/signup" variant="primary" className="hidden-mobile">
                Sign up
              </CapsuleButton>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              setFeaturesOpen(false);
              setMobileOpen((v) => !v);
            }}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            aria-controls="public-mobile-sheet"
            className="mobile-menu-trigger ph-mobile-trigger"
          >
            {mobileOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
          </button>
        </div>
      </header>

      {/* Features Frosted 2-column Popover (single blurred layer) */}
      <AnimatePresence>
        {featuresOpen && (
          <motion.div
            id="public-features-popover"
            role="region"
            aria-label="Workspace features"
            className="ph-popover"
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={SPRING_MICRO}
          >
            <div className="ph-feature-card">
              <div className="ph-feature-head">
                <span className="caldera-chip-lemon ph-feature-badge">
                  <User size={13} strokeWidth={2} aria-hidden="true" />
                  For Individuals
                </span>
                <strong className="display-font ph-feature-title">
                  Personal Finance Workspace
                </strong>
                <p className="ph-feature-desc">
                  Full-context plain-English narrations, multi-account cash flow, and recurring subscription controls.
                </p>
              </div>
              <ul className="ph-feature-list">
                {PERSONAL_HIGHLIGHTS.map((item) => (
                  <li key={item} className="ph-feature-item">
                    <Check size={14} strokeWidth={2.2} className="ph-check-orange" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <div className="ph-feature-cta">
                <CapsuleButton
                  href="/personal"
                  variant="primary"
                  onClick={() => setFeaturesOpen(false)}
                >
                  Explore Personal
                </CapsuleButton>
              </div>
            </div>

            <div className="ph-feature-card">
              <div className="ph-feature-head">
                <span className="caldera-chip-violet ph-feature-badge">
                  <Briefcase size={13} strokeWidth={2} aria-hidden="true" />
                  For CAs &amp; Firms
                </span>
                <strong className="display-font ph-feature-title">
                  CA Workspace
                </strong>
                <p className="ph-feature-desc">
                  12-month Apr–Mar FY coverage, Tally Masters, reconciliation splits, and 1-click TallyPrime exports.
                </p>
              </div>
              <ul className="ph-feature-list">
                {CA_HIGHLIGHTS.map((item) => (
                  <li key={item} className="ph-feature-item">
                    <Check size={14} strokeWidth={2.2} className="ph-check-violet" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <div className="ph-feature-cta">
                <CapsuleButton
                  href="/ca"
                  variant="primary"
                  onClick={() => setFeaturesOpen(false)}
                >
                  Explore CA
                </CapsuleButton>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Frosted Sheet (bounce: 0, 44px min tap targets) */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.nav
            id="public-mobile-sheet"
            aria-label="Mobile navigation"
            className="ph-mobile-sheet"
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={SHEET_SPRING}
          >
            <Link
              href="/personal"
              className={pathname === "/personal" ? "ph-mobile-link is-active" : "ph-mobile-link"}
              onClick={() => setMobileOpen(false)}
            >
              <span>Personal Finance</span>
              <span className="ph-mobile-meta">Individuals</span>
            </Link>
            <Link
              href="/ca"
              className={pathname === "/ca" ? "ph-mobile-link is-active" : "ph-mobile-link"}
              onClick={() => setMobileOpen(false)}
            >
              <span>CA Workspace</span>
              <span className="ph-mobile-meta">Firms</span>
            </Link>
            <Link
              href="/pricing"
              className={pathname === "/pricing" ? "ph-mobile-link is-active" : "ph-mobile-link"}
              onClick={() => setMobileOpen(false)}
            >
              <span>Pricing</span>
            </Link>
            <Link
              href="/security"
              className={pathname === "/security" ? "ph-mobile-link is-active" : "ph-mobile-link"}
              onClick={() => setMobileOpen(false)}
            >
              <span>Security &amp; DPA</span>
            </Link>

            <hr className="dotted-rule ph-mobile-rule" />

            <div className="ph-mobile-actions">
              {session.signedIn ? (
                <CapsuleButton
                  href="/workspaces?choose=1"
                  variant="primary"
                  className="ph-mobile-full"
                  onClick={() => setMobileOpen(false)}
                >
                  Workspaces
                </CapsuleButton>
              ) : (
                <>
                  <Link
                    href="/login"
                    className="ph-mobile-secondary"
                    onClick={() => setMobileOpen(false)}
                  >
                    Sign in
                  </Link>
                  <CapsuleButton
                    href="/signup"
                    variant="primary"
                    onClick={() => setMobileOpen(false)}
                  >
                    Sign up
                  </CapsuleButton>
                </>
              )}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </div>
  );
}
