// Test-process boundary only. Never imported by application code.
const nativeFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw);
    if (['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))
        return nativeFetch(input, init);
    if ((url.hostname === 'ui-audit.invalid' || url.hostname.endsWith('.supabase.co')) && url.pathname.startsWith('/rest/v1/')) {
        const rows = url.pathname.endsWith('/billing_plans') ? [
            { code: 'personal_free', name: 'Synthetic personal free', family: 'personal', billing_interval: 'monthly', amount_inr_paise: 0, upload_limit: 5, page_limit: 30, active: true },
            { code: 'ca_free', name: 'Synthetic CA free', family: 'ca', billing_interval: 'monthly', amount_inr_paise: 0, upload_limit: 5, page_limit: 30, seat_limit: 2, client_limit: 3, active: true },
        ] : [];
        return new Response(JSON.stringify(rows), { headers: { 'Content-Type': 'application/json', 'Content-Range': '0-1/2' } });
    }
    throw Error('External network blocked by offline UI test boundary: ' + url.origin + url.pathname);
};
