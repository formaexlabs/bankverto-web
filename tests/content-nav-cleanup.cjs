const {styleSection}=require('./stylesheet-contract.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
const nav=read('app/components/AppNav.tsx');
assert(nav.includes('["Planning","/plan"]')&&nav.includes('["Analytics","/analytics"]')&&nav.includes('["Transactions","/transactions"]'),'Personal tools are grouped in workbench routes');
assert(nav.includes('["Books & matching","/ca/books"]')&&nav.includes('["Tally & rules","/ca/tally"]'),'CA specialist tools use consolidated workbenches');
for(const href of ['/ca/books?tab=reconciliation','/ca/books?tab=invoices','/ca/tally?tab=rules','/ca/tally?tab=mapping','/ca/reports','/ca/reports?tab=activity'])assert(nav.includes('"'+href+'"'),'all CA tools stay discoverable');
assert(nav.includes('["Statements","/ca/documents"]'),'CA statement navigation uses a task-specific label');
assert(!nav.includes('practiceManage')&&!nav.includes('<summary>Management</summary>'),'do not stack redundant CA management subtabs');
assert(!nav.includes('>Upgrade</span>'),'unavailable purchases must not dominate workspace navigation');
assert(!nav.includes('>Plan &amp; usage</span>')&&read('app/(app)/settings/page.tsx').includes('Help & support'),'sidebar keeps Help without duplicating billing and usage');
assert(!nav.includes('[["Overview","/dashboard"],["Statements","/statements"],["Transactions","/transactions"],["Analytics","/analytics"],["Accounts","/accounts"],["Reports","/reports"]]'),'financial reports are not an extra primary navigation item');
assert(nav.includes('["Financial reports","/analytics?tab=reports"]')&&nav.includes('personalMore.map(([label,href])=>({label,href}))')&&nav.includes('label:"Billing & usage"'),'report and billing routes remain discoverable through page search');
assert(nav.includes('s.rpc("is_admin")')&&!nav.includes('useState(!!admin)'),'admin nav depends only on approved database owner');
const dashboard=read('app/(app)/dashboard/page.tsx');
assert(dashboard.includes("supabase.rpc('is_admin')")&&!dashboard.includes("profile?.role"),'admin quota is checked by owner-identity RPC');
assert(!dashboard.includes(' (UTC)')&&!dashboard.includes('Workspace ready'),'remove misleading usage timezone and redundant status');
const pricing=read('app/(public)/pricing/PricingCheckout.tsx');
assert(pricing.includes('visible.map')&&!pricing.includes('comparePlans')&&!pricing.includes('Show free only'),'all eligible plans remain visible without a redundant filter');
assert(!pricing.includes('include applicable taxes'),'prices cannot claim final tax treatment before launch');
const status=read('app/components/FeatureAccess.tsx');
assert(status.includes('Availability depends on the plan')&&!status.includes('Upgrade practice'),'gated tools show account status without promising purchases');
const settings=read('app/(app)/settings/SettingsClient.tsx');
const practice=read('app/(app)/ca/settings/CASettingsClient.tsx');
assert(!settings.includes('Upgrade Personal')&&!practice.includes('Upgrade practice'),'settings should not repeatedly upsell deferred purchases');
assert(settings.includes('id="billing"')&&settings.includes('href="/settings?tab=billing"')&&practice.includes("href={href('/ca/settings?tab=billing')}"),'billing is accessible from scoped settings instead of the sidebar');
assert(!practice.includes('settings-admin-links'),'practice activity links do not duplicate the sidebar');
assert(!practice.includes('How your team sees this workspace.'),'retired team setup not promoted');
const picker=read('app/(app)/workspaces/page.tsx');
assert(!picker.includes('statements and your team'),'workspace setup excludes removed team management');
const footer=read('app/components/Footer.tsx');
assert(!footer.includes('telemetry-pill'),'no repeated decorative footer feature label');
assert(footer.includes('href={helpHref}'),'CA footer Help is scoped to its practice');
const readinessNotice=read('app/components/ProcessingAvailability.tsx');
assert(readinessNotice.includes('useState<boolean|null>(null)')&&readinessNotice.includes('if(ready!==false)return null')&&!readinessNotice.includes('Checking statement-processing availability'),'public pages never show a yellow banner during readiness loading');
const analytics=read('app/(app)/analytics/AnalyticsView.tsx');
assert(analytics.includes('canAccessReports===true')&&analytics.includes('href={reportHref}')&&analytics.includes('Financial report'),'analytics offers reports only to workspaces with the actual report entitlement');
const publicShell=read('app/components/PersistentShell.tsx');
assert(publicShell.includes('dynamic(()=>import("./AppNav"))')&&publicShell.includes('dynamic(()=>import("./WorkspaceContextBar"))'),'public routes must not eagerly ship authenticated workspace navigation');
assert(!publicShell.includes('import AppNav from "./AppNav"')&&!publicShell.includes("import WorkspaceContextBar from './WorkspaceContextBar'"),'private navigation modules stay split from the public client bundle');
const fastProxy=read('proxy.ts');
assert(fastProxy.includes('const publicFastPaths=new Set([')&&fastProxy.includes('publicFastPaths.has(path)'),'only explicit public GET/HEAD routes can skip session lookup');
const journeyMotion=read('app/components/FeatureJourneys.module.css');
const featuresMotion=read('app/(public)/features/FeaturesPage.module.css');
const pricingMotion=read('app/(public)/pricing/PricingExperience.module.css');
for(const stylesheet of [journeyMotion,featuresMotion,pricingMotion]){
 if(/animation\s*:\s*[^;]+/.test(stylesheet))assert(stylesheet.includes('@media (pointer:coarse)')&&stylesheet.includes('animation:none!important'),'continuous decor should not slow touch devices');
 assert(stylesheet.includes('prefers-reduced-motion:reduce'),'accessible reduced motion must remain');
}
assert(!featuresMotion.includes('animation:'),'the Features landing stays static rather than adding continuous decorative motion');
assert(!journeyMotion.includes('filter:drop-shadow(')&&!journeyMotion.includes('animation:drift 9s'),'large sample dashboards should not animate under expensive raster filters');
const home=read('app/components/HomeExperience.tsx');
const homeStyles=read('app/components/HomeExperience.module.css');
const featuresStyles=read('app/(public)/features/FeaturesPage.module.css');
assert(home.includes('aria-label="Main navigation"')&&home.includes('aria-label="Mobile main navigation"'),'public navigation remains semantic and accessible');
assert(homeStyles.includes('.links>a:focus-visible::after')&&featuresStyles.includes('.topNav>a:hover,.topNav>a:focus-visible'),'top-level public links keep consistent keyboard-focus and hover treatments');
const productLanding=read('app/components/FeatureLanding.tsx');
const sharedMenu=read('app/components/PublicWorkspacesMenu.tsx');
const sharedMenuStyles=read('app/components/PublicWorkspacesMenu.module.css');
const featuresPage=read('app/(public)/features/page.tsx');
const journeys=read('app/components/FeatureJourneys.tsx');
const journeyCss=read('app/components/FeatureJourneys.module.css');
const featuresTourCss=read('app/(public)/features/FeaturesPage.module.css');
const pricingExperience=read('app/(public)/pricing/page.tsx');
const pricingCss=read('app/(public)/pricing/PricingExperience.module.css');
for(const story of ['function Converter(','function Personal(','function Practice('])assert(journeys.includes(story),'each flagship public page must have its own distinct layout: '+story);
for(const area of ['converterWorktop','personalCanvas','practiceHeroGrid'])assert(journeys.includes('styles.'+area)&&journeyCss.includes('.'+area),'each flagship journey needs its own responsive visual structure: '+area);
assert(productLanding.includes('FeatureJourneys kind={kind}')&&journeys.includes('page.sections.map'),'three flagship routes retain crawlable, plan-aware FAQ copy');
assert(featuresPage.includes('className={styles.storyboard}')&&featuresTourCss.includes('.proofGrid{display:grid;grid-template-columns:')&&featuresPage.includes('className={styles.proofGrid}'),'Features has a unique illustrated tour, not a copied transaction preview');
assert(pricingExperience.includes('PricingExperience.module.css')&&pricingExperience.includes('<PricingCheckout plans={plans.data||[]} packs={packs.data||[]} paymentReady={paymentReady}/>'),'pricing design preserves the complete verified checkout component');
assert(pricingCss.includes('.intro')&&pricingExperience.includes('id="pricing-heading"')&&pricingExperience.includes('<PricingCheckout plans={plans.data||[]} packs={packs.data||[]} paymentReady={paymentReady}/>'),'Pricing presents one compact introduction before the functional Personal/CA selector');
assert(journeyCss.includes('prefers-reduced-motion:reduce')&&featuresTourCss.includes('prefers-reduced-motion:reduce')&&pricingCss.includes('prefers-reduced-motion:reduce'),'all original illustrations respect reduced motion');
assert(!journeys.includes('<video')&&!featuresPage.includes('<video')&&!pricingExperience.includes('<video'),'no heavy autoplay videos added to public routes');
assert(home.includes('<PublicWorkspacesMenu/>')&&home.includes('<PublicWorkspacesMenu mobile/>'),'homepage desktop and mobile headers use one Workspaces menu');
assert(home.includes('<Link href="/features">Features</Link>')&&featuresPage.includes('aria-current="page">Features</Link>'),'Features is a clear public navigation destination with current-page indication');
function headerPart(source,opening){
 const i=source.indexOf(opening);
 assert(i>=0,'missing public navigation '+opening);
 const end=source.indexOf('</nav>',i);
 assert(end>i,'missing closing public navigation');
 return source.slice(i,end);
}
const headerStarts=[
 headerPart(home,'<nav className={styles.links} aria-label="Main navigation">'),
 headerPart(home,'<nav aria-label="Mobile main navigation"'),
 headerPart(productLanding,'<nav className={styles.topNav} aria-label="Product navigation">'),
 headerPart(featuresPage,'<nav className={styles.topNav} aria-label="Product navigation">'),
 headerPart(pricingExperience,'<nav className={styles.publicNav} aria-label="Product navigation">'),
];
assert(headerStarts.every(nav=>nav.includes('href="/features"')&&nav.includes('<PublicWorkspacesMenu')&&nav.includes('href="/pricing"')),'every public header should show Features, Workspaces and Pricing');
assert(headerStarts.every(nav=>!nav.includes('>Converter</Link>')),'no public header should duplicate Converter as a top-level tab');
assert(headerStarts.every(nav=>!nav.includes('Features</summary>')),'Features must be a direct link, never a dropdown');
for(const feature of ['Subscription and Recurring Payment Tracker','Savings Goals and Annual Expenses','Chart of Accounts Mapping','Bank Reconciliation and Exception Review','CA Team Access and Client Portal','Audit Trail and Review History']){
 assert(featuresPage.includes(feature),'the single Features page should represent the supported tool: '+feature);
}

assert(!home.includes('<a href="#workflow">How it works</a>')&&home.includes('id="workflow"'),'How It Works is removed from header but stays on homepage');

assert(productLanding.includes('<PublicWorkspacesMenu activeHref=')&&featuresPage.includes('<PublicWorkspacesMenu/>'),'other public product headers also share Workspaces navigation');
assert(sharedMenu.includes('<details')&&sharedMenu.includes('<summary')&&sharedMenu.includes('Workspaces'),'Workspaces expands natively by click or keyboard');
assert(sharedMenu.includes('href="/personal-finance"')&&sharedMenu.includes('href="/accountant-workspace"'),'both real workspace destinations remain in the dropdown');
assert(sharedMenu.includes('aria-current=')&&sharedMenuStyles.includes('.trigger:focus-visible')&&sharedMenuStyles.includes('.mobile>.panel'),'Workspaces menu has accessible current state, focus and mobile stacking');
assert(!home.includes('<Link href="/personal-finance">Personal Finance</Link>')&&!home.includes('<Link href="/accountant-workspace">CA Workspace</Link>'),'two workspace links are not duplicated as primary tabs');
const pricingPage=read('app/(public)/pricing/page.tsx');
assert(!home.includes('Processing availability applies')&&!home.includes('Paid checkout is not available yet.'),'home does not hardcode service downtime or payments');
assert(pricingPage.includes('paymentReady={paymentReady}')&&!pricingPage.includes('Paid checkout is currently unavailable.'),'pricing reflects configured checkout readiness');
const breadcrumbs=read('app/components/WorkspaceContextBar.tsx');
assert(!breadcrumbs.includes('workspace-context-actions'),'breadcrumb no longer duplicates Help and Switch workspace');
const invoice=read('app/(app)/ca/invoices/InvoicesView.tsx');
assert(!invoice.includes('per practice in this preview'),'working invoice register is not labelled a prototype');
console.log('PASS reduced navigation hierarchy, sole-admin routing, truthful billing/copy, and no retired-feature claims');

const pickerHeader=styleSection('system/public.css');
assert(pickerHeader.includes('min-height:84px')&&pickerHeader.includes('padding:clamp(16px,2vw,24px) clamp(22px,3vw,38px)'),'workspace header has a visible inset and balanced spacing');
assert(read('app/(app)/workspaces/page.tsx').includes('className="workspace-header-action"')&&read('app/(app)/workspaces/new/page.tsx').includes('className="workspace-header-action"'),'both picker headers share accessible action styling');
