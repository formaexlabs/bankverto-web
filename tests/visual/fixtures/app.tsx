import React from 'react';
import { fixturePath } from './path';
import { createRoot } from 'react-dom/client';
import PersistentShell from '../../../app/components/PersistentShell';
import CALayout from '../../../app/ca/layout';
import NotFound from '../../../app/not-found';
import { apiData } from './supabase';
import Page0 from '../../../app/page';
import Page1 from '../../../app/login/page';
import Page2 from '../../../app/signup/page';
import Page3 from '../../../app/forgot-password/page';
import Page4 from '../../../app/reset-password/page';
import Page5 from '../../../app/pricing/page';
import Page6 from '../../../app/bank-statement-to-excel/page';
import Page7 from '../../../app/contact/page';
import Page8 from '../../../app/cookies/page';
import Page9 from '../../../app/policies/page';
import Page10 from '../../../app/privacy/page';
import Page11 from '../../../app/refunds/page';
import Page12 from '../../../app/subprocessors/page';
import Page13 from '../../../app/support/page';
import Page14 from '../../../app/terms/page';
import Page15 from '../../../app/dashboard/page';
import Page16 from '../../../app/transactions/page';
import Page17 from '../../../app/statements/page';
import Page18 from '../../../app/accounts/page';
import Page19 from '../../../app/budgets/page';
import Page20 from '../../../app/analytics/page';
import Page21 from '../../../app/billing/page';
import Page22 from '../../../app/ca/page';
import Page23 from '../../../app/ca/clients/page';
import Page24 from '../../../app/ca/review/page';
import Page25 from '../../../app/ca/ledger/page';
const routes: Record<string, {
    component: any;
    client: boolean;
}> = { '/': { component: Page0, client: false },
    '/login': { component: Page1, client: false },
    '/signup': { component: Page2, client: false },
    '/forgot-password': { component: Page3, client: true },
    '/reset-password': { component: Page4, client: true },
    '/pricing': { component: Page5, client: false },
    '/bank-statement-to-excel': { component: Page6, client: false },
    '/contact': { component: Page7, client: false },
    '/cookies': { component: Page8, client: false },
    '/policies': { component: Page9, client: false },
    '/privacy': { component: Page10, client: false },
    '/refunds': { component: Page11, client: false },
    '/subprocessors': { component: Page12, client: false },
    '/support': { component: Page13, client: false },
    '/terms': { component: Page14, client: false },
    '/dashboard': { component: Page15, client: false },
    '/transactions': { component: Page16, client: false },
    '/statements': { component: Page17, client: false },
    '/accounts': { component: Page18, client: true },
    '/budgets': { component: Page19, client: true },
    '/analytics': { component: Page20, client: false },
    '/billing': { component: Page21, client: false },
    '/ca': { component: Page22, client: false },
    '/ca/clients': { component: Page23, client: true },
    '/ca/review': { component: Page24, client: true },
    '/ca/ledger': { component: Page25, client: true } };
window.addEventListener('error', event => { document.body.dataset.fixtureError = event.message; });
window.addEventListener('unhandledrejection', event => { document.body.dataset.fixtureError = String(event.reason); });
const reportError = console.error;
console.error = (...args) => { document.body.dataset.fixtureConsoleError = args.map(String).join(' '); reportError(...args); };
// Fetch is mocked before any application component renders. Reject all unknown
// external requests instead of silently contacting Supabase/payment providers.
window.fetch = async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, location.origin);
    if (url.origin !== location.origin)
        throw Error('External network blocked in UI fixture');
    if (!url.pathname.startsWith('/api/'))
        throw Error('Unexpected fixture fetch: ' + url.pathname);
    return new Response(JSON.stringify(apiData), { headers: { 'Content-Type': 'application/json' } });
};
async function render() { const route = routes[fixturePath()]; const content = route ? (route.client ? <route.component /> : await route.component({ searchParams: Promise.resolve(Object.fromEntries(new URLSearchParams(location.search))), params: Promise.resolve({}) })) : <NotFound />; createRoot(document.getElementById('root')!).render(<PersistentShell>{fixturePath().startsWith('/ca') ? <CALayout>{content}</CALayout> : content}</PersistentShell>); }
render().catch(error => { document.body.dataset.fixtureError = String(error); throw error; });
