export type AppView =
  | 'home'
  | 'directory'
  | 'cbt'
  | 'admissions'
  | 'auth'
  | 'dashboard'
  | 'site';

export interface AppRoute {
  view: AppView;
  slug?: string;
}

const SIMPLE_ROUTES: Record<string, AppView> = {
  '': 'home',
  home: 'home',
  directory: 'directory',
  cbt: 'cbt',
  admissions: 'admissions',
  auth: 'auth',
  dashboard: 'dashboard',
};

/**
 * Parse the hash portion of the URL into an app route.
 * Examples:
 *   ""                  -> { view: 'home' }
 *   "#/directory"       -> { view: 'directory' }
 *   "#/school/riverside" -> { view: 'site', slug: 'riverside' }
 */
export function parseHashRoute(hash: string): AppRoute {
  // Only hash routes beginning with "#/" are app routes. Plain anchors such as
  // "#section-about" are in-page navigation and must leave the current view alone.
  if (hash && !hash.startsWith('#/')) return { view: 'home' };

  const clean = hash.replace(/^#\/?/, '').trim();
  if (!clean) return { view: 'home' };

  const [prefix, ...rest] = clean.split('/');
  if (prefix === 'school') {
    const slug = decodeURIComponent(rest.join('/')).trim();
    return slug ? { view: 'site', slug } : { view: 'home' };
  }

  return { view: SIMPLE_ROUTES[prefix] ?? 'home' };
}

/** Build the hash URL for a route without mutating the browser history. */
export function routeToHash(view: AppView, slug?: string): string {
  if (view === 'site') {
    return slug ? `#/school/${encodeURIComponent(slug)}` : '#/';
  }
  return view === 'home' ? '#/' : `#/${view}`;
}
