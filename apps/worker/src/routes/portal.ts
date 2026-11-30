import { Hono } from 'hono';
import type { AppVariables, Env } from '../env.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';

export const portalRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

portalRoutes.use('*', requireAuth);

// ───────────────────────────────────────────────
// PARENT PORTAL — strict parent_student_links join
// ───────────────────────────────────────────────

portalRoutes.get('/parent/children', requirePermission('portal:parent_read_linked'), async (c) => {
  const session = c.get('session');
  const rows = await c.env.DB.prepare(
    `SELECT s.id, s.admission_no, s.full_name, s.status,
            c.name AS class_name, psl.relationship
     FROM parent_student_links psl
     INNER JOIN students s ON s.id = psl.student_id
     LEFT JOIN classes c ON c.id = s.class_id
     WHERE psl.parent_user_id = ? AND psl.institution_id = ?`
  )
    .bind(session.sub, session.institutionId)
    .all();
  return c.json({ children: rows.results ?? [] });
});

portalRoutes.get('/parent/children/:studentId/report-cards', requirePermission('portal:parent_read_linked'), async (c) => {
  const session = c.get('session');
  const studentId = c.req.param('studentId');

  // Enforce: parent may only read their own linked child
  const link = await c.env.DB.prepare(
    `SELECT id FROM parent_student_links WHERE parent_user_id = ? AND student_id = ? AND institution_id = ?`
  ).bind(session.sub, studentId, session.institutionId).first();
  if (!link) return c.json({ error: 'Access denied' }, 403);

  const rows = await c.env.DB.prepare(
    `SELECT r.id, r.scores_json, r.total_score, r.average_score, r.remarks, r.published,
            t.name AS term_name, ast.name AS session_name
     FROM report_cards r
     INNER JOIN terms t ON t.id = r.term_id
     INNER JOIN academic_sessions ast ON ast.id = t.session_id
     WHERE r.student_id = ? AND r.institution_id = ? AND r.published = 1
     ORDER BY r.created_at DESC`
  ).bind(studentId, session.institutionId).all();
  return c.json({ reportCards: rows.results ?? [] });
});

portalRoutes.get('/parent/children/:studentId/attendance', requirePermission('portal:parent_read_linked'), async (c) => {
  const session = c.get('session');
  const studentId = c.req.param('studentId');

  const link = await c.env.DB.prepare(
    `SELECT id FROM parent_student_links WHERE parent_user_id = ? AND student_id = ? AND institution_id = ?`
  ).bind(session.sub, studentId, session.institutionId).first();
  if (!link) return c.json({ error: 'Access denied' }, 403);

  const rows = await c.env.DB.prepare(
    `SELECT attendance_date, status FROM attendance_records
     WHERE student_id = ? AND institution_id = ?
     ORDER BY attendance_date DESC LIMIT 90`
  ).bind(studentId, session.institutionId).all();
  return c.json({ attendance: rows.results ?? [] });
});

portalRoutes.get('/parent/children/:studentId/invoices', requirePermission('portal:parent_read_linked'), async (c) => {
  const session = c.get('session');
  const studentId = c.req.param('studentId');

  const link = await c.env.DB.prepare(
    `SELECT id FROM parent_student_links WHERE parent_user_id = ? AND student_id = ? AND institution_id = ?`
  ).bind(session.sub, studentId, session.institutionId).first();
  if (!link) return c.json({ error: 'Access denied' }, 403);

  const rows = await c.env.DB.prepare(
    `SELECT id, title, amount_cents, paid_cents, currency, status, due_date
     FROM fee_invoices WHERE student_id = ? AND institution_id = ?
     ORDER BY created_at DESC`
  ).bind(studentId, session.institutionId).all();
  return c.json({ invoices: rows.results ?? [] });
});

portalRoutes.get('/parent/announcements', requirePermission('portal:parent_read_linked'), async (c) => {
  const session = c.get('session');
  const rows = await c.env.DB.prepare(
    `SELECT id, title, body, audience, created_at FROM announcements
     WHERE institution_id = ? AND (audience = 'all' OR audience = 'parents')
     ORDER BY created_at DESC LIMIT 20`
  ).bind(session.institutionId).all();
  return c.json({ announcements: rows.results ?? [] });
});

// ───────────────────────────────────────────────
// STUDENT PORTAL — strict student_user_id = sub
// ───────────────────────────────────────────────

portalRoutes.get('/student/me', requirePermission('portal:student_read_self'), async (c) => {
  const session = c.get('session');
  const row = await c.env.DB.prepare(
    `SELECT s.id, s.admission_no, s.full_name, s.status,
            c.name AS class_name
     FROM students s
     LEFT JOIN classes c ON c.id = s.class_id
     WHERE s.user_id = ? AND s.institution_id = ?`
  ).bind(session.sub, session.institutionId).first();
  if (!row) return c.json({ error: 'Student record not found' }, 404);
  return c.json({ student: row });
});

portalRoutes.get('/student/report-cards', requirePermission('portal:student_read_self'), async (c) => {
  const session = c.get('session');
  const student = await c.env.DB.prepare(
    `SELECT id FROM students WHERE user_id = ? AND institution_id = ?`
  ).bind(session.sub, session.institutionId).first<{ id: string }>();
  if (!student) return c.json({ error: 'Student record not found' }, 404);

  const rows = await c.env.DB.prepare(
    `SELECT r.id, r.scores_json, r.total_score, r.average_score, r.remarks, r.published,
            t.name AS term_name, ast.name AS session_name
     FROM report_cards r
     INNER JOIN terms t ON t.id = r.term_id
     INNER JOIN academic_sessions ast ON ast.id = t.session_id
     WHERE r.student_id = ? AND r.institution_id = ? AND r.published = 1
     ORDER BY r.created_at DESC`
  ).bind(student.id, session.institutionId).all();
  return c.json({ reportCards: rows.results ?? [] });
});

portalRoutes.get('/student/attendance', requirePermission('portal:student_read_self'), async (c) => {
  const session = c.get('session');
  const student = await c.env.DB.prepare(
    `SELECT id FROM students WHERE user_id = ? AND institution_id = ?`
  ).bind(session.sub, session.institutionId).first<{ id: string }>();
  if (!student) return c.json({ error: 'Student record not found' }, 404);

  const rows = await c.env.DB.prepare(
    `SELECT attendance_date, status FROM attendance_records
     WHERE student_id = ? AND institution_id = ?
     ORDER BY attendance_date DESC LIMIT 90`
  ).bind(student.id, session.institutionId).all();
  return c.json({ attendance: rows.results ?? [] });
});

portalRoutes.get('/student/exams', requirePermission('portal:student_read_self'), async (c) => {
  const session = c.get('session');
  const rows = await c.env.DB.prepare(
    `SELECT id, title, duration_minutes, starts_at, ends_at, status
     FROM cbt_exams
     WHERE institution_id = ? AND status = 'published'
     ORDER BY starts_at DESC`
  ).bind(session.institutionId).all();
  return c.json({ exams: rows.results ?? [] });
});

portalRoutes.get('/student/announcements', requirePermission('portal:student_read_self'), async (c) => {
  const session = c.get('session');
  const rows = await c.env.DB.prepare(
    `SELECT id, title, body, audience, created_at FROM announcements
     WHERE institution_id = ? AND (audience = 'all' OR audience = 'students')
     ORDER BY created_at DESC LIMIT 20`
  ).bind(session.institutionId).all();
  return c.json({ announcements: rows.results ?? [] });
});

portalRoutes.get('/student/invoices', requirePermission('portal:student_read_self'), async (c) => {
  const session = c.get('session');
  const student = await c.env.DB.prepare(
    `SELECT id FROM students WHERE user_id = ? AND institution_id = ?`
  ).bind(session.sub, session.institutionId).first<{ id: string }>();
  if (!student) return c.json({ error: 'Student record not found' }, 404);

  const rows = await c.env.DB.prepare(
    `SELECT id, title, amount_cents, paid_cents, currency, status, due_date
     FROM fee_invoices WHERE student_id = ? AND institution_id = ?
     ORDER BY created_at DESC`
  ).bind(student.id, session.institutionId).all();
  return c.json({ invoices: rows.results ?? [] });
});
