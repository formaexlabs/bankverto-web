export const fixturePath=()=>location.pathname.replace(/^\/(?:before|after)(?=\/|$)/,'')||'/';
export const fixtureHref=(href:string)=>href.startsWith('/')&&!href.startsWith('//')?(location.pathname.match(/^\/(before|after)(?=\/|$)/)?.[0]||'')+href:href;
