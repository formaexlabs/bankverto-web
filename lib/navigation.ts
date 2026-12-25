const privatePage = /^\/(upload|overview|accounts|transactions|subscriptions|upgrade|ca\/.+|workspaces|admin|statements|dashboard|analytics|assistant|merchant-memory|settings|billing|budgets|plan|reports)(\/|$)/;

export function isProtectedPage(pathname: string): boolean {
  return privatePage.test(pathname);
}

export function safeReturnTo(value: unknown, fallback = "/dashboard"): string {
  if (
    typeof value !== "string" ||
    value.length > 4096 ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    /[\u0000-\u0020\\]/.test(value)
  ) {
    return fallback;
  }
  try {
    const url = new URL(value, "https://bankverto.invalid");
    if (
      url.origin !== "https://bankverto.invalid" ||
      !(isProtectedPage(url.pathname) || url.pathname === "/privacy" || url.pathname === "/terms" || url.pathname === "/security")
    ) {
      return fallback;
    }
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}
