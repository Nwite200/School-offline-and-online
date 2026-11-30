import { Hono } from 'hono';
import type { AppVariables, Env } from '../env.js';
import { requireAuth, requirePermission, writeAuditLog } from '../middleware/auth.js';

export const admissionsRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

// ───────────────────────────────────────────────
// PUBLIC — submission & tracking (no auth)
// ───────────────────────────────────────────────

admissionsRoutes.get('/cycles/:slug', async (c) => {
  const slug = c.req.param('slug');
  const row = await c.env.DB.prepare(
    `SELECT ac.id, ac.title, ac.form_schema_json
     FROM admission_cycles ac
     INNER JOIN institutions i ON i.id = ac.institution_id
     WHERE i.slug = ? AND ac.is_open = 1
     ORDER BY ac.created_at DESC LIMIT 1`
  ).bind(slug).first<{ id: string; title: string; form_schema_json: string }>();
  if (!row) return c.json({ error: 'No open admission cycle found' }, 404);
  return c.json({ cycle: { id: row.id, title: row.title, schema: JSON.parse(row.form_schema_json) } });
});

admissionsRoutes.post('/apply/:cycleId', async (c) => {
  const cycleId = c.req.param('cycleId');
  const body = await c.req.json<{
    applicantName?: string;
    guardianEmail?: string;
    targetClass?: string;
    payload?: Record<string, unknown>;
  }>();

  if (!body.applicantName || !body.guardianEmail || !body.targetClass) {
    return c.json({ error: 'applicantName, guardianEmail, and targetClass are required' }, 400);
  }

  const cycle = await c.env.DB.prepare(
    `SELECT institution_id FROM admission_cycles WHERE id = ? AND is_open = 1`
  ).bind(cycleId).first<{ institution_id: string }>();
  if (!cycle) return c.json({ error: 'Cycle not found or closed' }, 404);

  const id = crypto.randomUUID();
  const trackingCode = `APP-${crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`;

  await c.env.DB.prepare(
    `INSERT INTO admission_applications
       (id, institution_id, cycle_id, tracking_code, applicant_name, guardian_email, target_class, payload_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    id, cycle.institution_id, cycleId, trackingCode,
    body.applicantName.trim(), body.guardianEmail.trim().toLowerCase(),
    body.targetClass.trim(), JSON.stringify(body.payload ?? {})
  ).run();

  return c.json({ id, trackingCode }, 201);
});

admissionsRoutes.get('/track/:trackingCode', async (c) => {
  const trackingCode = c.req.param('trackingCode');
  const row = await c.env.DB.prepare(
    `SELECT id, tracking_code, applicant_name, target_class, status, decision_notes, created_at, updated_at
     FROM admission_applications WHERE tracking_code = ?`
  ).bind(trackingCode).first();
  if (!row) return c.json({ error: 'Application not found' }, 404);
  return c.json({ application: row });
});

// ───────────────────────────────────────────────
// AUTHENTICATED — review, decide, enrol
// ───────────────────────────────────────────────

admissionsRoutes.use('/manage/*', requireAuth);

// Admission cycles — the public application window for a school
admissionsRoutes.get('/manage/cycles', requirePermission('admissions:review'), async (c) => {
  const session = c.get('session');
  const rows = await c.env.DB.prepare(
    `SELECT ac.id, ac.title, ac.is_open, ac.form_schema_json, ac.created_at,
            (SELECT COUNT(*) FROM admission_applications aa WHERE aa.cycle_id = ac.id) AS application_count
     FROM admission_cycles ac
     WHERE ac.institution_id = ?
     ORDER BY ac.created_at DESC`
  )
    .bind(session.institutionId)
    .all();
  return c.json({ cycles: rows.results ?? [] });
});

admissionsRoutes.post('/manage/cycles', requirePermission('admissions:review'), async (c) => {
  const session = c.get('session');
  const body = await c.req.json<{ title?: string; formSchema?: unknown }>();

  if (!body.title?.trim()) {
    return c.json({ error: 'title is required' }, 400);
  }

  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    `INSERT INTO admission_cycles (id, institution_id, title, is_open, form_schema_json, created_at)
     VALUES (?, ?, ?, 1, ?, datetime('now'))`
  )
    .bind(id, session.institutionId, body.title.trim(), JSON.stringify(body.formSchema ?? []))
    .run();

  await writeAuditLog(c.env.DB, {
    institutionId: session.institutionId,
    actorUserId: session.sub,
    actorRole: session.role,
    action: 'admissions.cycle_created',
    resourceType: 'admission_cycle',
    resourceId: id,
    details: { title: body.title.trim() },
  });

  return c.json({ id, title: body.title.trim(), isOpen: true }, 201);
});

admissionsRoutes.patch('/manage/cycles/:id', requirePermission('admissions:review'), async (c) => {
  const session = c.get('session');
  const id = c.req.param('id');
  const body = await c.req.json<{ title?: string; isOpen?: boolean }>();

  const existing = await c.env.DB.prepare(
    `SELECT id, title, is_open FROM admission_cycles WHERE id = ? AND institution_id = ?`
  )
    .bind(id, session.institutionId)
    .first<{ id: string; title: string; is_open: number }>();

  if (!existing) return c.json({ error: 'Admission cycle not found' }, 404);

  const nextTitle = body.title?.trim() || existing.title;
  const nextOpen = body.isOpen === undefined ? existing.is_open : body.isOpen ? 1 : 0;

  await c.env.DB.prepare(
    `UPDATE admission_cycles SET title = ?, is_open = ? WHERE id = ? AND institution_id = ?`
  )
    .bind(nextTitle, nextOpen, id, session.institutionId)
    .run();

  await writeAuditLog(c.env.DB, {
    institutionId: session.institutionId,
    actorUserId: session.sub,
    actorRole: session.role,
    action: nextOpen ? 'admissions.cycle_opened' : 'admissions.cycle_closed',
    resourceType: 'admission_cycle',
    resourceId: id,
  });

  return c.json({ ok: true, isOpen: nextOpen === 1 });
});

admissionsRoutes.get('/manage/applications', requirePermission('admissions:review'), async (c) => {
  const session = c.get('session');
  const statusFilter = c.req.query('status') ?? '';
  const sql = statusFilter
    ? `SELECT id, tracking_code, applicant_name, guardian_email, target_class, status, created_at
       FROM admission_applications WHERE institution_id = ? AND status = ? ORDER BY created_at DESC`
    : `SELECT id, tracking_code, applicant_name, guardian_email, target_class, status, created_at
       FROM admission_applications WHERE institution_id = ? ORDER BY created_at DESC`;

  const rows = statusFilter
    ? await c.env.DB.prepare(sql).bind(session.institutionId, statusFilter).all()
    : await c.env.DB.prepare(sql).bind(session.institutionId).all();

  return c.json({ applications: rows.results ?? [] });
});

admissionsRoutes.patch('/manage/applications/:id', requirePermission('admissions:review'), async (c) => {
  const session = c.get('session');
  const id = c.req.param('id');
  const body = await c.req.json<{
    status?: 'submitted' | 'under_review' | 'accepted' | 'rejected';
    decisionNotes?: string;
  }>();

  const validStatuses = ['submitted', 'under_review', 'accepted', 'rejected'];
  if (!body.status || !validStatuses.includes(body.status)) {
    return c.json(
      { error: `status must be one of: ${validStatuses.join(', ')}. Use the enrol endpoint to enrol an accepted applicant.` },
      400,
    );
  }

  const row = await c.env.DB.prepare(
    `SELECT id FROM admission_applications WHERE id = ? AND institution_id = ?`
  ).bind(id, session.institutionId).first();
  if (!row) return c.json({ error: 'Application not found' }, 404);

  await c.env.DB.prepare(
    `UPDATE admission_applications
     SET status = ?, decision_notes = COALESCE(?, decision_notes), updated_at = datetime('now')
     WHERE id = ? AND institution_id = ?`
  ).bind(body.status, body.decisionNotes ?? null, id, session.institutionId).run();

  await writeAuditLog(c.env.DB, {
    institutionId: session.institutionId,
    actorUserId: session.sub,
    actorRole: session.role,
    action: `admissions.${body.status}`,
    resourceType: 'admission_application',
    resourceId: id,
    details: { decisionNotes: body.decisionNotes },
  });

  return c.json({ ok: true, status: body.status });
});

admissionsRoutes.post('/manage/applications/:id/enrol', requirePermission('admissions:enrol'), async (c) => {
  const session = c.get('session');
  const id = c.req.param('id');
  const body = await c.req.json<{ admissionNo?: string }>();

  const app = await c.env.DB.prepare(
    `SELECT applicant_name, guardian_email, target_class, status
     FROM admission_applications WHERE id = ? AND institution_id = ?`
  ).bind(id, session.institutionId).first<{
    applicant_name: string; guardian_email: string; target_class: string; status: string;
  }>();
  if (!app) return c.json({ error: 'Application not found' }, 404);
  if (app.status !== 'accepted') return c.json({ error: 'Only accepted applications can be enrolled' }, 400);

  const cls = await c.env.DB.prepare(
    `SELECT id FROM classes WHERE institution_id = ? AND LOWER(name) = LOWER(?) LIMIT 1`
  ).bind(session.institutionId, app.target_class).first<{ id: string }>();

  const studentId = crypto.randomUUID();
  const admissionNo = body.admissionNo?.trim() ?? `ENR-${Date.now().toString(36).toUpperCase().slice(-6)}`;

  const duplicate = await c.env.DB.prepare(
    `SELECT id FROM students WHERE institution_id = ? AND admission_no = ?`
  )
    .bind(session.institutionId, admissionNo)
    .first();
  if (duplicate) {
    return c.json({ error: 'An admission number with that value already exists' }, 409);
  }

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO students (id, institution_id, admission_no, full_name, class_id)
       VALUES (?, ?, ?, ?, ?)`
    ).bind(studentId, session.institutionId, admissionNo, app.applicant_name, cls?.id ?? null),
    c.env.DB.prepare(
      `UPDATE admission_applications SET status = 'enrolled', updated_at = datetime('now')
       WHERE id = ? AND institution_id = ?`
    ).bind(id, session.institutionId),
  ]);

  await writeAuditLog(c.env.DB, {
    institutionId: session.institutionId,
    actorUserId: session.sub,
    actorRole: session.role,
    action: 'admissions.enrolled',
    resourceType: 'student',
    resourceId: studentId,
    details: { applicationId: id, admissionNo },
  });

  return c.json({ studentId, admissionNo }, 201);
});
