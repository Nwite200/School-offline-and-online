import { Hono } from 'hono';
import type { AppVariables, Env } from '../env.js';
import { requireAuth, requirePermission, writeAuditLog } from '../middleware/auth.js';

export const supportRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

supportRoutes.use('*', requireAuth);

supportRoutes.get('/sessions', requirePermission('support:grant_session'), async (c) => {
  const session = c.get('session');
  const rows = await c.env.DB.prepare(
    `SELECT s.id, s.assistant_user_id, u.email AS assistant_email, u.full_name AS assistant_name,
            s.scope, s.reason, s.expires_at, s.revoked_at, s.created_at
     FROM support_sessions s
     INNER JOIN users u ON u.id = s.assistant_user_id
     WHERE s.institution_id = ?
     ORDER BY s.created_at DESC`
  )
    .bind(session.institutionId)
    .all();

  return c.json({ sessions: rows.results ?? [] });
});

supportRoutes.post('/sessions', requirePermission('support:grant_session'), async (c) => {
  const session = c.get('session');
  const body = await c.req.json<{
    assistantUserId?: string;
    scope?: string;
    reason?: string;
    durationMinutes?: number;
  }>();

  if (!body.assistantUserId || !body.scope || !body.reason) {
    return c.json({ error: 'assistantUserId, scope, and reason are required' }, 400);
  }

  const minutes = Math.min(480, Math.max(15, Number(body.durationMinutes ?? 60)));
  const expiresAt = new Date(Date.now() + minutes * 60_000).toISOString();
  const id = crypto.randomUUID();

  await c.env.DB.prepare(
    `INSERT INTO support_sessions (id, institution_id, assistant_user_id, approved_by_user_id, scope, reason, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(id, session.institutionId, body.assistantUserId, session.sub, body.scope, body.reason, expiresAt)
    .run();

  await writeAuditLog(c.env.DB, {
    institutionId: session.institutionId,
    actorUserId: session.sub,
    actorRole: session.role,
    action: 'support.session_granted',
    resourceType: 'support_session',
    resourceId: id,
    details: { assistantUserId: body.assistantUserId, scope: body.scope, expiresAt },
  });

  return c.json({ id, expiresAt }, 201);
});

supportRoutes.post('/sessions/:id/revoke', requirePermission('support:grant_session'), async (c) => {
  const session = c.get('session');
  const id = c.req.param('id');

  await c.env.DB.prepare(
    `UPDATE support_sessions SET revoked_at = datetime('now')
     WHERE id = ? AND institution_id = ?`
  )
    .bind(id, session.institutionId)
    .run();

  await writeAuditLog(c.env.DB, {
    institutionId: session.institutionId,
    actorUserId: session.sub,
    actorRole: session.role,
    action: 'support.session_revoked',
    resourceType: 'support_session',
    resourceId: id,
  });

  return c.json({ ok: true, revoked: true });
});
