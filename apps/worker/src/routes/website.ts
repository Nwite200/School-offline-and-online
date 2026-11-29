import { Hono } from 'hono';
import type { AppVariables, Env } from '../env.js';
import { requireAuth, requirePermission, writeAuditLog } from '../middleware/auth.js';

export const websiteRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

websiteRoutes.use('*', requireAuth);

websiteRoutes.get('/config', requirePermission('website:write_draft'), async (c) => {
  const session = c.get('session');
  const row = await c.env.DB.prepare(
    `SELECT w.*, i.name, i.slug, i.subdomain, i.custom_domain
     FROM website_configs w
     INNER JOIN institutions i ON i.id = w.institution_id
     WHERE w.institution_id = ?`
  )
    .bind(session.institutionId)
    .first();

  if (!row) {
    return c.json({ error: 'Website configuration not found' }, 404);
  }
  return c.json({ config: row });
});

websiteRoutes.put('/config', requirePermission('website:write_draft'), async (c) => {
  const session = c.get('session');
  const body = await c.req.json<{
    templateId?: string;
    palette?: Record<string, string>;
    typography?: Record<string, string>;
    logoUrl?: string;
    hero?: Record<string, unknown>;
    sections?: unknown[];
    seo?: Record<string, unknown>;
    directoryOptIn?: boolean;
  }>();

  const existing = await c.env.DB.prepare(
    `SELECT template_id, palette_json, typography_json, logo_url, hero_json, sections_json, seo_json, directory_opt_in
     FROM website_configs WHERE institution_id = ?`
  )
    .bind(session.institutionId)
    .first<{
      template_id: string;
      palette_json: string;
      typography_json: string;
      logo_url: string;
      hero_json: string;
      sections_json: string;
      seo_json: string;
      directory_opt_in: number;
    }>();

  if (!existing) {
    return c.json({ error: 'Website configuration not found' }, 404);
  }

  await c.env.DB.prepare(
    `UPDATE website_configs
     SET template_id = ?, palette_json = ?, typography_json = ?, logo_url = ?,
         hero_json = ?, sections_json = ?, seo_json = ?, directory_opt_in = ?,
         updated_at = datetime('now')
     WHERE institution_id = ?`
  )
    .bind(
      body.templateId ?? existing.template_id,
      body.palette ? JSON.stringify(body.palette) : existing.palette_json,
      body.typography ? JSON.stringify(body.typography) : existing.typography_json,
      body.logoUrl ?? existing.logo_url,
      body.hero ? JSON.stringify(body.hero) : existing.hero_json,
      body.sections ? JSON.stringify(body.sections) : existing.sections_json,
      body.seo ? JSON.stringify(body.seo) : existing.seo_json,
      body.directoryOptIn === undefined ? existing.directory_opt_in : body.directoryOptIn ? 1 : 0,
      session.institutionId
    )
    .run();

  await writeAuditLog(c.env.DB, {
    institutionId: session.institutionId,
    actorUserId: session.sub,
    actorRole: session.role,
    action: 'website.draft_updated',
    resourceType: 'website_config',
    resourceId: session.institutionId,
  });

  return c.json({ ok: true });
});

websiteRoutes.post('/publish', requirePermission('website:publish'), async (c) => {
  const session = c.get('session');
  await c.env.DB.prepare(
    `UPDATE website_configs
     SET is_published = 1, published_at = datetime('now'), updated_at = datetime('now')
     WHERE institution_id = ?`
  )
    .bind(session.institutionId)
    .run();

  await writeAuditLog(c.env.DB, {
    institutionId: session.institutionId,
    actorUserId: session.sub,
    actorRole: session.role,
    action: 'website.published',
    resourceType: 'website_config',
    resourceId: session.institutionId,
  });

  return c.json({ ok: true, isPublished: true });
});

websiteRoutes.post('/unpublish', requirePermission('website:publish'), async (c) => {
  const session = c.get('session');
  await c.env.DB.prepare(
    `UPDATE website_configs
     SET is_published = 0, updated_at = datetime('now')
     WHERE institution_id = ?`
  )
    .bind(session.institutionId)
    .run();

  await writeAuditLog(c.env.DB, {
    institutionId: session.institutionId,
    actorUserId: session.sub,
    actorRole: session.role,
    action: 'website.unpublished',
    resourceType: 'website_config',
    resourceId: session.institutionId,
  });

  return c.json({ ok: true, isPublished: false });
});
