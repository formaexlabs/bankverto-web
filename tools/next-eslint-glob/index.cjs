'use strict';

const {globSync, isDynamicPattern} = require('tinyglobby');
const {dirname, isAbsolute, resolve} = require('node:path');

// This is scoped to @next/eslint-plugin-next's get-root-dirs helper, whose
// only fast-glob call is globSync(pattern, {onlyDirectories: true}). It is
// deliberately not a replacement for the rest of fast-glob's API.
exports.globSync = (pattern, options) => {
  if (typeof pattern !== 'string' || options?.onlyDirectories !== true ||
      Object.keys(options).some((key) => key !== 'onlyDirectories')) {
    throw new TypeError('Unexpected Next.js ESLint directory-glob API; review the scoped override');
  }
  if (pattern.length > 4096) throw new TypeError('Next.js ESLint directory pattern exceeds 4096 characters');
  // Next processes each rootDir entry separately, so a standalone exclusion
  // selects no roots. Like fast-glob, globstar walking excludes its static base.
  if (pattern.startsWith('!') && !pattern.startsWith('!(')) return [];
  let base;
  if (/(^|\/)\*\*(\/|$)/.test(pattern)) {
    base = pattern;
    while (isDynamicPattern(base)) base = dirname(base);
    base = resolve(base);
  }
  const settings = {onlyDirectories: true, expandDirectories: false, absolute: isAbsolute(pattern)};
  const matches = globSync(pattern, settings);
  const excludedBases = new Set(base ? [base] : []);
  const trailingGlobstar = /\/\*\*\/?$/.exec(pattern);
  if (trailingGlobstar) {
    const prefix = pattern.slice(0, trailingGlobstar.index);
    const wildcardPrefix = /[?*[(]/.test(prefix);
    if (wildcardPrefix && prefix.includes('{')) {
      throw new TypeError('Combined brace/wildcard recursion requires review of the Next.js ESLint adapter');
    }
    if (wildcardPrefix) matches.push(...globSync(prefix, settings));
    else if (prefix.includes('{')) {
      for (const directory of globSync(prefix, settings)) excludedBases.add(resolve(directory));
    }
  }
  return [...new Set(matches
    .map((directory) => directory.replace(/\/$/, '') || '/')
    .filter((directory) => !excludedBases.has(resolve(directory))))];
};
