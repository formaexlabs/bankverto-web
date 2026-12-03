/** Single source for public navigation and footer links, so header, footer and sitemap cannot drift. */
export const PUBLIC_NAV = [
  {label: 'Pricing', href: '/pricing'},
  {label: 'Security', href: '/security'},
] as const;

export const FEATURE_MENU = [
  {
    href: '/personal', chip: 'For Individuals', chipTone: 'lemon', title: 'Personal Finance Workspace',
    summary: 'Import statements, read plain-English transactions, track subscriptions and export clean records.',
    flow: ['Upload', 'Overview', 'Accounts', 'Transactions', 'Subscriptions', 'Upgrade'],
  },
  {
    href: '/ca', chip: 'For CAs & Firms', chipTone: 'violet', title: 'CA Workspace',
    summary: 'Convert client statements, review exceptions against the source and prepare books for Tally.',
    flow: ['Upload', 'Clients', 'Client workspace', 'Upgrade'],
  },
] as const;

export const FOOTER_COLUMNS = [
  {title: 'Product', links: [['Personal Finance', '/personal'], ['CA Workspace', '/ca'], ['Pricing', '/pricing']]},
  {title: 'Trust & Legal', links: [['Privacy Policy', '/privacy'], ['Terms of Service', '/terms'], ['Security & Data', '/security']]},
  {title: 'Account', links: [['Log In', '/login'], ['Sign Up', '/signup'], ['Contact Support', '/contact']]},
] as const;
