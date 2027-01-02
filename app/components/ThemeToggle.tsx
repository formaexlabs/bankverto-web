"use client";

import { useEffect, useSyncExternalStore } from "react";
import { motion } from "framer-motion";
import { Monitor, Moon, Sun } from "lucide-react";
import { SPRING_MICRO } from "@/lib/motion";
import {
  THEME_CHANGE_EVENT,
  applyClientTheme,
  nextThemePreference,
  readClientTheme,
  type ThemePreference,
} from "@/lib/theme";

const THEME_OPTIONS: ReadonlyArray<{
  value: ThemePreference;
  label: string;
  Icon: typeof Monitor;
}> = [
  { value: "system", label: "System", Icon: Monitor },
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
];

function subscribeTheme(onStoreChange: () => void): () => void {
  window.addEventListener(THEME_CHANGE_EVENT, onStoreChange);
  return () => window.removeEventListener(THEME_CHANGE_EVENT, onStoreChange);
}

function getServerTheme(): ThemePreference {
  return "system";
}

function useThemePreference(): [ThemePreference, (next: ThemePreference) => void] {
  const theme = useSyncExternalStore(subscribeTheme, readClientTheme, getServerTheme);
  useEffect(() => {
    if (theme === "light" || theme === "dark") {
      document.documentElement.dataset.theme = theme;
    } else {
      delete document.documentElement.dataset.theme;
    }
  }, [theme]);
  return [theme, applyClientTheme];
}

export function ThemeToggle({
  variant = "sidebar",
  className = "",
}: {
  variant?: "public" | "sidebar";
  className?: string;
}) {
  const [theme, setTheme] = useThemePreference();
  const next = nextThemePreference(theme);
  const currentOption =
    THEME_OPTIONS.find((option) => option.value === theme) ?? THEME_OPTIONS[0];
  const { Icon } = currentOption;
  const label = `Theme: ${currentOption.label}. Switch to ${next}`;

  const cls = [
    "theme-toggle-btn",
    variant === "public" ? "is-public" : "is-sidebar",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.94 }}
      transition={SPRING_MICRO}
      onClick={() => setTheme(next)}
      aria-label={label}
      title={`Theme: ${currentOption.label} (click for ${next})`}
      className={cls}
    >
      <Icon size={16} strokeWidth={2} aria-hidden="true" />
      {variant === "sidebar" ? (
        <span className="theme-toggle-label">{currentOption.label}</span>
      ) : null}
    </motion.button>
  );
}

export function ThemeSegmentedControl({
  layoutId = "settings-theme-thumb",
}: {
  layoutId?: string;
}) {
  const [theme, setTheme] = useThemePreference();

  return (
    <div
      className="theme-segmented"
      role="radiogroup"
      aria-label="Appearance theme"
    >
      {THEME_OPTIONS.map(({ value, label, Icon }) => {
        const selected = theme === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={selected}
            className={`theme-segmented-option${selected ? " is-active" : ""}`}
            onClick={() => setTheme(value)}
          >
            {selected ? (
              <motion.span
                layoutId={layoutId}
                transition={SPRING_MICRO}
                className="theme-segmented-thumb"
                aria-hidden="true"
              />
            ) : null}
            <Icon
              size={15}
              strokeWidth={2}
              aria-hidden="true"
              className="theme-segmented-content"
            />
            <span className="theme-segmented-content">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
