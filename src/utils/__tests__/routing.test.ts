import { describe, expect, it } from 'vitest';
import { parseRouteFromPathname, pathnameForTab } from '../routing';

describe('client-side routing helpers', () => {
  it('maps pathnames to tabs consistently', () => {
    expect(parseRouteFromPathname('/')).toBe('dashboard');
    expect(parseRouteFromPathname('/timeline')).toBe('timeline');
    expect(parseRouteFromPathname('/timeline/')).toBe('timeline');
    expect(parseRouteFromPathname('/compare')).toBe('compare');
    expect(parseRouteFromPathname('/settings')).toBe('settings');
    expect(parseRouteFromPathname('/unknown-route')).toBe('dashboard');
  });

  it('maps tabs back to canonical URL paths', () => {
    expect(pathnameForTab('dashboard')).toBe('/');
    expect(pathnameForTab('timeline')).toBe('/timeline');
    expect(pathnameForTab('compare')).toBe('/compare');
    expect(pathnameForTab('settings')).toBe('/settings');
  });
});
