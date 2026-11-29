import { Hono } from 'hono';
import type { PublicSchoolProfile } from '@school/shared';
import type { AppVariables, Env } from '../env.js';

export const publicRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

// Public School Discovery Directory — ONLY returns published + directory-consented schools
publicRoutes.get('/directory', async (c) => {
  const country = c.req.query('country')?.trim() ?? '';
  const state = c.req.query('state')?.trim() ?? '';
  const city = c.req.query('city')?.trim() ?? '';
  const institutionType = c.req.query('institutionType')?.trim() ?? '';
  const level = c.req.query('level')?.trim() ?? '';
  const q = c.req.query('q')?.trim().toLowerCase() ?? '';

  const conditions: string[] = ['w.is_published = 1', 'w.directory_opt_in = 1', "i.status = 'active'"];
  const params: string[] = [];

  if (country) {
    conditions.push('LOWER(i.country) = LOWER(?)');
    params.push(country);
  }
  if (state) {
    conditions.push('LOWER(i.state) = LOWER(?)');
    params.push(state);
  }
  if (city) {
    conditions.push('LOWER(i.city) = LOWER(?)');
    params.push(city);
  }
  if (institutionType) {
    conditions.push('LOWER(i.institution_type) = LOWER(?)');
    params.push(institutionType);
  }
  if (q) {
    conditions.push('(LOWER(i.name) LIKE ? OR LOWER(i.city) LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }

  const sql = `
    SELECT i.id, i.name, i.slug, i.subdomain, i.institution_type, i.education_levels_json,
           i.country, i.state, i.city, w.logo_url, w.hero_json
    FROM institutions i
    INNER JOIN website_configs w ON w.institution_id = i.id
    WHERE ${conditions.join(' AND ')}
    ORDER BY i.name ASC
    LIMIT 50
  `;

  const result = await c.env.DB.prepare(sql).bind(...params).all<{
    id: string;
    name: string;
    slug: string;
    subdomain: string;
    institution_type: string;
    education_levels_json: string;
    country: string;
    state: string;
    city: string;
    logo_url: string;
    hero_json: string;
  }>();

  const items = (result.results ?? [])
    .map((row) => {
      const levels = safeJsonParse<string[]>(row.education_levels_json, []);
      const hero = safeJsonParse<{ tagline?: string }>(row.hero_json, {});
      return {
        institutionId: row.id,
        name: row.name,
        slug: row.slug,
        subdomain: row.subdomain,
        institutionType: row.institution_type,
        educationLevels: levels,
        country: row.country,
        state: row.state,
        city: row.city,
        logoUrl: row.logo_url,
        tagline: hero.tagline ?? '',
      };
    })
    .filter((item) => {
      if (!level) return true;
      return item.educationLevels.some((l) => l.toLowerCase() === level.toLowerCase());
    });

  return c.json({ items });
});

// Public School Website — ONLY explicitly published data, never student/financial/exam records
publicRoutes.get('/schools/:slug', async (c) => {
  const slug = c.req.param('slug');
  const row = await c.env.DB.prepare(
    `SELECT i.id, i.name, i.slug, i.subdomain, i.custom_domain, i.institution_type,
            i.education_levels_json, i.country, i.state, i.city, i.address,
            i.contact_email, i.contact_phone,
            w.template_id, w.palette_json, w.typography_json, w.logo_url,
            w.hero_json, w.sections_json, w.seo_json, w.is_published, w.published_at
     FROM institutions i
     INNER JOIN website_configs w ON w.institution_id = i.id
     WHERE i.slug = ? AND w.is_published = 1 AND i.status = 'active'
     LIMIT 1`
  )
    .bind(slug)
    .first<{
      id: string;
      name: string;
      slug: string;
      subdomain: string;
      custom_domain: string | null;
      institution_type: string;
      education_levels_json: string;
      country: string;
      state: string;
      city: string;
      address: string;
      contact_email: string;
      contact_phone: string;
      template_id: string;
      palette_json: string;
      typography_json: string;
      logo_url: string;
      hero_json: string;
      sections_json: string;
      seo_json: string;
      is_published: number;
      published_at: string | null;
    }>();

  if (!row) {
    return c.json({ error: 'Published school website not found' }, 404);
  }

  const profile: PublicSchoolProfile = {
    institutionId: row.id,
    name: row.name,
    slug: row.slug,
    subdomain: row.subdomain,
    customDomain: row.custom_domain,
    institutionType: row.institution_type,
    educationLevels: safeJsonParse(row.education_levels_json, []),
    country: row.country,
    state: row.state,
    city: row.city,
    address: row.address,
    contactEmail: row.contact_email,
    contactPhone: row.contact_phone,
    templateId: row.template_id,
    palette: safeJsonParse(row.palette_json, {
      primary: '#00C8F8',
      accent: '#FF2E4C',
      surface: '#F6FAFD',
      ink: '#0A111F',
    }),
    typography: safeJsonParse(row.typography_json, {
      display: 'Plus Jakarta Sans',
      body: 'Inter',
    }),
    logoUrl: row.logo_url,
    hero: safeJsonParse(row.hero_json, {
      headline: row.name,
      tagline: '',
      ctaLabel: 'Apply Now',
      ctaHref: '#admissions',
    }),
    sections: safeJsonParse(row.sections_json, []).filter((s: { visible?: boolean }) => s.visible !== false),
    seo: safeJsonParse(row.seo_json, {
      title: row.name,
      description: '',
    }),
    publishedAt: row.published_at,
  };

  return c.json({ school: profile });
});

publicRoutes.get('/schools/:slug/sitemap.xml', async (c) => {
  const slug = c.req.param('slug');
  const row = await c.env.DB.prepare(
    `SELECT i.slug, w.published_at FROM institutions i
     INNER JOIN website_configs w ON w.institution_id = i.id
     WHERE i.slug = ? AND w.is_published = 1`
  )
    .bind(slug)
    .first<{ slug: string; published_at: string | null }>();

  if (!row) {
    return c.text('Not found', 404);
  }

  const baseUrl = `https://${row.slug}.${c.env.APP_DOMAIN ?? 'schoolplatform.local'}`;
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${baseUrl}/</loc>
    <lastmod>${(row.published_at ?? new Date().toISOString()).slice(0, 10)}</lastmod>
  </url>
</urlset>`;

  return c.text(xml, 200, { 'Content-Type': 'application/xml; charset=utf-8' });
});
