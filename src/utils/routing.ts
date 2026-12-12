import type { NavTab } from '../types/physique';

const ROUTE_TO_TAB: Record<string, NavTab> = {
  '/': 'dashboard',
  '/timeline': 'timeline',
  '/compare': 'compare',
  '/settings': 'settings',
};

const TAB_TO_ROUTE: Record<NavTab, string> = {
  dashboard: '/',
  timeline: '/timeline',
  compare: '/compare',
  settings: '/settings',
};

export function parseRouteFromPathname(pathname: string): NavTab {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return ROUTE_TO_TAB[normalized] ?? 'dashboard';
}

export function pathnameForTab(tab: NavTab): string {
  return TAB_TO_ROUTE[tab];
}
