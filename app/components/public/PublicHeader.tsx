"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Menu,
  X,
} from "lucide-react";
import CapsuleButton from "@/app/components/caldera/CapsuleButton";
import { BrandMark } from "@/app/components/Brand";
import { ThemeToggle } from "@/app/components/ThemeToggle";

export type PublicHeaderSession =
  | { signedIn: false }
  | {
      signedIn: true;
      hasPersonal: boolean;
      caWorkspaceId: string | null;
      caCount: number;
    };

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
  const [mobileOpen, setMobileOpen] = useState(false);
  const navRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Navigating closes mobile menu; compared during render rather than in an effect.
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setMobileOpen(false);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const hasOpenOverlay = mobileOpen;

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
          <Link
            href="/personal"
            className={pathname === "/personal" ? "ph-nav-link is-active" : "ph-nav-link"}
          >
            Personal
          </Link>

          <Link
            href="/ca"
            className={pathname === "/ca" ? "ph-nav-link is-active" : "ph-nav-link"}
          >
            CA
          </Link>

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
