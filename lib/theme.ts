export type ThemePreference = "system" | "light" | "dark";

export const THEME_COOKIE_NAME = "bv_theme";
export const THEME_COOKIE_MAX_AGE = 31536000;
export const THEME_CHANGE_EVENT = "bankverto:theme-change";

export function parseThemePreference(raw?: string | null): ThemePreference {
  if (raw === "light" || raw === "dark" || raw === "system") {
    return raw;
  }
  return "system";
}

export function themePreferenceToAttr(
  theme: ThemePreference,
): "light" | "dark" | undefined {
  return theme === "light" || theme === "dark" ? theme : undefined;
}

export function readClientTheme(): ThemePreference {
  if (typeof document === "undefined") return "system";
  const parts = document.cookie ? document.cookie.split(";") : [];
  for (const part of parts) {
    const [rawName, ...rest] = part.trim().split("=");
    if (rawName === THEME_COOKIE_NAME) {
      return parseThemePreference(decodeURIComponent(rest.join("=")));
    }
  }
  return "system";
}

export function applyClientTheme(theme: ThemePreference): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (theme === "light" || theme === "dark") {
    root.dataset.theme = theme;
  } else {
    delete root.dataset.theme;
  }
  document.cookie = `${THEME_COOKIE_NAME}=${encodeURIComponent(theme)}; Path=/; SameSite=Lax; Max-Age=${THEME_COOKIE_MAX_AGE}`;
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<ThemePreference>(THEME_CHANGE_EVENT, { detail: theme }),
    );
  }
}

export function nextThemePreference(current: ThemePreference): ThemePreference {
  if (current === "system") return "light";
  if (current === "light") return "dark";
  return "system";
}
