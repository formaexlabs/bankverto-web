export const fixturePath = () => location.pathname.replace(/^\/(?:before|functional|layers|after)(?=\/|$)/, '') || '/';
export const fixtureHref = (href: string) => href.startsWith('/') && !href.startsWith('//') ? (location.pathname.match(/^\/(before|functional|layers|after)(?=\/|$)/)?.[0] || '') + href : href;
