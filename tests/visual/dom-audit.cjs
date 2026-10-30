// Shared read-only DOM inspection used by local Playwright and connected Chrome.
module.exports = function domAudit(root = document) {
    const view = root.defaultView;
    const visible = e => {
        for (let p = e.parentElement; p; p = p.parentElement) {
            if (p.tagName === 'DETAILS' && !p.open && !p.querySelector(':scope>summary')?.contains(e))
                return false;
        }
        const r = e.getBoundingClientRect(), s = view.getComputedStyle(e);
        return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
    };
    const describe = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' ? '.' + e.className.trim().replace(/\s+/g, '.') : '');
    const name = e => e.getAttribute('aria-label') || e.getAttribute('aria-labelledby')?.split(/\s+/).map(id => root.getElementById(id)?.textContent || '').join(' ') || [...e.labels || []].map(l => l.textContent).join(' ') || e.getAttribute('title') || ((e.tagName === 'BUTTON' || e.getAttribute('role') === 'button') ? e.textContent : '') || (['submit', 'button', 'reset'].includes(e.type) ? e.value : '');
    const overflow = [...root.querySelectorAll('body *')].filter(visible).filter(e => {
        const r = e.getBoundingClientRect();
        if (r.left >= -1 && r.right <= view.innerWidth + 1)
            return false;
        if (e.closest('[aria-hidden="true"]') || e.matches('.skip-link'))
            return false;
        for (let p = e.parentElement; p && p !== root.body; p = p.parentElement) {
            const s = view.getComputedStyle(p);
            if (['auto', 'scroll', 'hidden', 'clip'].includes(s.overflowX))
                return false;
        }
        return true;
    }).map(describe);
    const controls = [...root.querySelectorAll('input:not([type="hidden"]),select,textarea,button,[role="button"]')].filter(visible);
    const targets = [...root.querySelectorAll('a,button,input:not([type="hidden"]),select,textarea,summary')].filter(visible).map(e => { const target = e.type === 'checkbox' && e.closest('label') ? e.closest('label') : e; const r = target.getBoundingClientRect(); return { selector: describe(e), text: name(e) || e.textContent?.trim().slice(0, 45), width: r.width, height: r.height }; });
    const properties = ['display', 'position', 'font', 'color', 'backgroundColor', 'padding', 'margin', 'border', 'gap', 'gridTemplateColumns', 'gridTemplateRows', 'minWidth', 'maxWidth', 'overflowX'];
    const styleSamples = [...root.querySelectorAll('.btn,.card,[class*="auth-"],.identity-ledger,.mobile-card-table,[class*="app-nav-"],.section-head,.table-wrap,.mobile-card-table td,.brand-lockup')].map((element, index) => {
        const style = view.getComputedStyle(element), rect = element.getBoundingClientRect(), caption = view.getComputedStyle(element, '::before');
        return { key: element.tagName + '.' + element.className + '@' + index, properties: Object.fromEntries(properties.map(key => [key, style[key]])), rect: [rect.x, rect.y, rect.width, rect.height].map(value => Math.round(value * 100) / 100), caption: { content: caption.content, display: caption.display, font: caption.font } };
    });
    return { styleSamples, width: view.innerWidth, scrollWidth: root.documentElement.scrollWidth, h1: [...root.querySelectorAll('h1')].filter(visible).length, unnamed: controls.filter(e => !name(e)?.trim()).map(describe), overflow, targets, footerCallouts: root.querySelectorAll('.footer-callout').length, fixtureError: root.body.dataset.fixtureError || null, consoleError: root.body.dataset.fixtureConsoleError || null };
};
