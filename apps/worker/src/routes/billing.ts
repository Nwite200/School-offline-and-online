import { Hono } from 'hono';
import type { AppVariables, Env } from '../env.js';
import { requireAuth, requirePermission, writeAuditLog } from '../middleware/auth.js';

export const billingRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

billingRoutes.use('*', requireAuth);
billingRoutes.use('*', requirePermission('billing:manage'));

const PLAN_LIMITS: Record<string, { maxStudents: number; maxStorageMb: number }> = {
  starter_free:  { maxStudents: 150,   maxStorageMb: 500   },
  pro:           { maxStudents: 1_500, maxStorageMb: 10_000 },
  enterprise:    { maxStudents: 99_999, maxStorageMb: 100_000 },
};

billingRoutes.get('/subscription', async (c) => {
  const session = c.get('session');
  const row = await c.env.DB.prepare(
    `SELECT s.id, s.plan_tier, s.status, s.trial_ends_at, s.current_period_end,
            s.max_students, s.max_storage_mb,
            (SELECT COUNT(*) FROM students WHERE institution_id = s.institution_id AND status = 'active') AS student_count
     FROM subscriptions s WHERE s.institution_id = ?`
  ).bind(session.institutionId).first();
  return c.json({ subscription: row ?? null });
});

billingRoutes.post('/upgrade', async (c) => {
  const session = c.get('session');
  const body = await c.req.json<{ planTier?: string }>();
  const tier = body.planTier ?? '';
  if (!['pro', 'enterprise'].includes(tier)) {
    return c.json({ error: 'planTier must be "pro" or "enterprise"' }, 400);
  }

  const limits = PLAN_LIMITS[tier];
  const periodEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

  await c.env.DB.prepare(
    `UPDATE subscriptions
     SET plan_tier = ?, status = 'active', current_period_end = ?,
         max_students = ?, max_storage_mb = ?
     WHERE institution_id = ?`
  ).bind(tier, periodEnd, limits.maxStudents, limits.maxStorageMb, session.institutionId).run();

  await c.env.DB.prepare(
    `UPDATE institutions SET plan_tier = ? WHERE id = ?`
  ).bind(tier, session.institutionId).run();

  await writeAuditLog(c.env.DB, {
    institutionId: session.institutionId,
    actorUserId: session.sub,
    actorRole: session.role,
    action: `billing.upgraded_to_${tier}`,
    resourceType: 'subscription',
    resourceId: session.institutionId,
  });

  return c.json({ ok: true, planTier: tier, currentPeriodEnd: periodEnd, limits });
});

billingRoutes.post('/downgrade', async (c) => {
  const session = c.get('session');
  const limits = PLAN_LIMITS['starter_free'];

  await c.env.DB.prepare(
    `UPDATE subscriptions
     SET plan_tier = 'starter_free', status = 'active', current_period_end = NULL,
         max_students = ?, max_storage_mb = ?
     WHERE institution_id = ?`
  ).bind(limits.maxStudents, limits.maxStorageMb, session.institutionId).run();

  await c.env.DB.prepare(
    `UPDATE institutions SET plan_tier = 'starter_free' WHERE id = ?`
  ).bind(session.institutionId).run();

  await writeAuditLog(c.env.DB, {
    institutionId: session.institutionId,
    actorUserId: session.sub,
    actorRole: session.role,
    action: 'billing.downgraded_to_starter_free',
    resourceType: 'subscription',
    resourceId: session.institutionId,
  });

  return c.json({ ok: true, planTier: 'starter_free', limits });
});

// Data export — institution-owned data only
billingRoutes.get('/export', async (c) => {
  const session = c.get('session');
  const tid = session.institutionId;

  const [institution, students, staff, exams, announcements] = await Promise.all([
    c.env.DB.prepare(`SELECT name, slug, country, state, city, contact_email, plan_tier FROM institutions WHERE id = ?`).bind(tid).first(),
    c.env.DB.prepare(`SELECT admission_no, full_name, status FROM students WHERE institution_id = ?`).bind(tid).all(),
    c.env.DB.prepare(`SELECT staff_no, full_name, title FROM staff WHERE institution_id = ?`).bind(tid).all(),
    c.env.DB.prepare(`SELECT title, duration_minutes, status FROM cbt_exams WHERE institution_id = ?`).bind(tid).all(),
    c.env.DB.prepare(`SELECT title, audience, created_at FROM announcements WHERE institution_id = ?`).bind(tid).all(),
  ]);

  await writeAuditLog(c.env.DB, {
    institutionId: tid,
    actorUserId: session.sub,
    actorRole: session.role,
    action: 'billing.data_exported',
    resourceType: 'institution',
    resourceId: tid,
  });

  return c.json({
    exportedAt: new Date().toISOString(),
    institution,
    students: students.results ?? [],
    staff: staff.results ?? [],
    exams: exams.results ?? [],
    announcements: announcements.results ?? [],
  });
});
