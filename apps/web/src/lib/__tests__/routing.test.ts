import { describe, expect, it } from 'vitest';
import { parseHashRoute, routeToHash } from '../routing.js';

describe('hash routing', () => {
  it('maps empty and simple hashes to app views', () => {
    expect(parseHashRoute('')).toEqual({ view: 'home' });
    expect(parseHashRoute('#/')).toEqual({ view: 'home' });
    expect(parseHashRoute('#/directory')).toEqual({ view: 'directory' });
    expect(parseHashRoute('#/admissions')).toEqual({ view: 'admissions' });
    expect(parseHashRoute('#/cbt')).toEqual({ view: 'cbt' });
    expect(parseHashRoute('#/auth')).toEqual({ view: 'auth' });
  });

  it('parses school website slugs, including encoded characters', () => {
    expect(parseHashRoute('#/school/riverside')).toEqual({
      view: 'site',
      slug: 'riverside',
    });
    expect(parseHashRoute('#/school/st-mary%20academy')).toEqual({
      view: 'site',
      slug: 'st-mary academy',
    });
    expect(parseHashRoute('#/school/')).toEqual({ view: 'home' });
  });

  it('falls back to home for unknown routes and plain anchors', () => {
    expect(parseHashRoute('#/not-a-real-page')).toEqual({ view: 'home' });
    expect(parseHashRoute('#section-about')).toEqual({ view: 'home' });
    expect(parseHashRoute('#admissions')).toEqual({ view: 'home' });
  });

  it('builds round-trippable hashes', () => {
    expect(routeToHash('home')).toBe('#/');
    expect(routeToHash('directory')).toBe('#/directory');
    expect(routeToHash('site', 'riverside prep')).toBe('#/school/riverside%20prep');
    expect(parseHashRoute(routeToHash('site', 'riverside prep'))).toEqual({
      view: 'site',
      slug: 'riverside prep',
    });
    expect(routeToHash('site')).toBe('#/');
  });
});
