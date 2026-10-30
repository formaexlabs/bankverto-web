import React from 'react';
import { fixtureHref } from './path';
export default function FixtureLink({ href, prefetch: _prefetch, replace: _replace, scroll: _scroll, onNavigate: _onNavigate, ...props }: React.ComponentProps<'a'> & {
    href: any;
    prefetch?: unknown;
    replace?: unknown;
    scroll?: unknown;
    onNavigate?: unknown;
}) { return <a {...props} href={fixtureHref(typeof href === 'string' ? href : href.pathname)}/>; }
