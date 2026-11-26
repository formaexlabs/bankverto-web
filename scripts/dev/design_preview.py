"""Optional, local Playwright audit for Bankverto's data-free design preview.

Requires an existing Python Playwright/Chromium installation. No production
account, backend credentials, paid service, or GitHub Actions runner needed.
Screenshots are captured only after the design-only banner is verified.
"""
import argparse
import json
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect

CORE = ["/", "/features", "/personal-finance", "/accountant-workspace", "/pricing"]
OTHER = [
    "/bank-statement-converter",
    "/features/pdf-bank-statement-converter",
    "/features/image-bank-statement-converter",
    "/features/bank-export-converter",
    "/features/bank-statement-to-tally-xml",
    "/personal-finance/subscription-tracker",
    "/personal-finance/ai-money-assistant",
    "/privacy", "/terms", "/refunds", "/cookies", "/contact", "/subprocessors",
]
WIDTHS = [320, 375, 390, 660, 768, 1024, 1440, 1920]
BANNER = "Design-only preview · No customer data, account access or payments."

def validate_origin(value):
    u = urlsplit(value)
    allowed = (
        (u.scheme == "https" and bool(u.hostname)
         and u.hostname.startswith("bankverto-")
         and u.hostname.endswith("-formaexlabs-projects.vercel.app")
         and u.port in (None, 443))
        or (u.scheme in ("http", "https") and u.hostname in ("127.0.0.1", "localhost"))
    )
    if not allowed or u.path not in ("", "/") or u.query or u.fragment or u.username or u.password:
        raise ValueError("Supply a Bankverto design preview or loopback origin, never production.")
    return value.rstrip("/")

def audit_layout(page, response, origin, width):
    if response is None or response.status != 200:
        raise AssertionError("Expected HTTP 200 from design-only route")
    if urlsplit(page.url).netloc != urlsplit(origin).netloc:
        raise AssertionError("Unexpected origin or authentication redirect; no screenshots captured")
    expect(page.get_by_text(BANNER, exact=True)).to_be_visible()
    if "noindex" not in response.headers.get("x-robots-tag", ""):
        raise AssertionError("Preview response is not explicitly noindex")
    expect(page.get_by_role("heading", level=1)).to_have_count(1)
    expect(page.get_by_role("heading", level=1)).to_be_visible()
    page.evaluate("document.fonts.ready")
    size = page.evaluate("() => ({viewport:document.documentElement.clientWidth, scroll:document.documentElement.scrollWidth})")
    if size["scroll"] > size["viewport"] + 2:
        raise AssertionError(f"Horizontal page overflow: {size}")
    if width <= 390:
        # The actual main heading must fit the viewport; document overflow alone
        # could miss an ancestor's overflow:clip.
        heading = page.get_by_role("heading", level=1).bounding_box()
        if heading is None or heading["x"] < -2 or heading["x"] + heading["width"] > width + 2:
            raise AssertionError("Main heading exceeds narrow viewport")

def audit_sample(page):
    group = page.get_by_role("group", name="Choose synthetic sample output format")
    expect(group).to_be_visible()
    for name in ("TABLE", "CSV", "XLSX", "JSON"):
        control = group.get_by_role("button", name=name, exact=True)
        expect(control).to_be_visible()
        box = control.bounding_box()
        if box is None or min(box["width"], box["height"]) < 43:
            raise AssertionError(f"Sample format {name} below touch target")
        control.click()
        expect(control).to_have_attribute("aria-pressed", "true")
    code = page.locator("#bv-sample-output pre")
    expect(code).to_contain_text('"runningBalance": "112000.00"')
    code.focus()
    expect(code).to_be_focused()
    previous = page.get_by_role("button", name="Previous source row")
    following = page.get_by_role("button", name="Next source row")
    expect(previous).to_be_disabled()
    following.click()
    expect(page.get_by_text("UPI/QR/12089 / REF 8841X21 / MERCH", exact=True).last).to_be_visible()
    expect(page.get_by_text("₹1,03,580.00", exact=True)).to_be_visible()
    following.click()
    expect(following).to_be_disabled()
    previous.click()
    previous.click()
    expect(previous).to_be_disabled()
    group.get_by_role("button", name="TABLE", exact=True).click()
    expect(group.get_by_role("button", name="TABLE", exact=True)).to_have_attribute("aria-pressed", "true")

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("origin", type=validate_origin)
    parser.add_argument("--all-routes", action="store_true")
    parser.add_argument("--output", type=Path, required=True, help="Local untracked output directory")
    parser.add_argument("--storage-state", type=Path, help="Existing local preview-access browser state, never commit it")
    parser.add_argument("--chromium", help="Existing Chromium executable path")
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    results = []
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chromium)
        for width in WIDTHS:
            context = browser.new_context(
                viewport={"width": width, "height": 900 if width > 768 else 844},
                reduced_motion="reduce",
                **({"storage_state": str(args.storage_state)} if args.storage_state else {}),
            )
            page = context.new_page()
            for route in CORE + (OTHER if args.all_routes else []):
                result = {"route": route, "width": width}
                try:
                    response = page.goto(args.origin + route, wait_until="domcontentloaded", timeout=30000)
                    audit_layout(page, response, args.origin, width)
                    if route == "/":
                        audit_sample(page)
                        animation = page.locator("#bv-hero-heading").evaluate("(el)=>getComputedStyle(el).animationName")
                        if animation != "none":
                            raise AssertionError("Hero still animates under reduced-motion preference")
                    name = route.strip("/").replace("/", "_") or "home"
                    page.screenshot(path=str(args.output / f"{width}-{name}.png"), full_page=True, animations="disabled")
                    result["passed"] = True
                except Exception as error:
                    # Never write headers, storage state, request bodies, or arbitrary page text.
                    result["passed"] = False
                    result["error"] = type(error).__name__
                    print(f"FAIL {width}px {route}: {type(error).__name__}", flush=True)
                else:
                    print(f"PASS {width}px {route}", flush=True)
                results.append(result)
            context.close()
        browser.close()
    (args.output / "results.json").write_text(json.dumps(results, indent=2), encoding="utf-8")
    failed = sum(not result["passed"] for result in results)
    print(f"{len(results)-failed}/{len(results)} route/viewport checks passed. Screenshots need human visual review.")
    return int(failed > 0)

if __name__ == "__main__":
    raise SystemExit(main())
