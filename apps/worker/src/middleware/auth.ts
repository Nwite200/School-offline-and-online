import type { Context, Next } from 'hono';
import { hasPermission, verifySessionToken, type Permission, type SessionClaims } from '@school/shared';
import type { AppVariables, Env } from '../env.js';

const DEV_FALLBACK_SECRET = 'dev-only-change-in-production-secret-key';

export function getJwtSecret(env: Env): string {
  return env.JWT_SECRET || DEV_FALLBACK_SECRET;
}

export async function writeAuditLog(
  db: D1Database,
  params: {
    institutionId: string | null;
    actorUserId: string | null;
    actorRole: string;
    action: string;
    resourceType: string;
    resourceId?: string | null;
    details?: Record<string, unknown>;
  }
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO audit_logs (id, institution_id, actor_user_id, actor_role, action, resource_type, resource_id, details_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      crypto.randomUUID(),
      params.institutionId,
      params.actorUserId,
      params.actorRole,
      params.action,
      params.resourceType,
      params.resourceId ?? null,
      JSON.stringify(params.details ?? {})
    )
    .run();
}

export async function requireAuth(
  c: Context<{ Bindings: Env; Variables: AppVariables }>,
  next: Next
): Promise<Response | void> {
  const authHeader = c.req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return c.json({ error: 'Authentication required' }, 401);
  }
  const token = authHeader.slice(7).trim();
  const claims = await verifySessionToken(token, getJwtSecret(c.env));
  if (!claims) {
    return c.json({ error: 'Invalid or expired session token' }, 401);
  }

  // Enforce time-limited, non-revoked support sessions for onboarding assistants
  if (claims.role === 'onboarding_assistant') {
    if (!claims.supportSessionId) {
      return c.json({ error: 'Onboarding assistant access requires an active support session' }, 403);
    }
    const supportRow = await c.env.DB.prepare(
      `SELECT id, expires_at, revoked_at FROM support_sessions
       WHERE id = ? AND institution_id = ? AND assistant_user_id = ?`
    )
      .bind(claims.supportSessionId, claims.institutionId, claims.sub)
      .first<{ id: string; expires_at: string; revoked_at: string | null }>();

    if (!supportRow || supportRow.revoked_at || new Date(supportRow.expires_at).getTime() <= Date.now()) {
      return c.json({ error: 'Support session expired or revoked' }, 403);
    }
  }

  c.set('session', claims as SessionClaims);
  await next();
}

export function requirePermission(permission: Permission) {
  return async (
    c: Context<{ Bindings: Env; Variables: AppVariables }>,
    next: Next
  ): Promise<Response | void> => {
    const session = c.get('session');
    if (!session || !hasPermission(session.role, permission)) {
      return c.json({ error: `Forbidden: missing permission ${permission}` }, 403);
    }
    await next();
  };
}
