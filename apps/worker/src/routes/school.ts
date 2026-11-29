import { Hono } from 'hono';
import type { AppVariables, Env } from '../env.js';
import { requireAuth, requirePermission, writeAuditLog } from '../middleware/auth.js';

export const schoolRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

schoolRoutes.use('*', requireAuth);

// Students
schoolRoutes.get('/students', requirePermission('school:manage_students'), async (c) => {
  const session = c.get('session');
  const rows = await c.env.DB.prepare(
    `SELECT s.id, s.admission_no, s.full_name, s.class_id, s.status, c.name AS class_name
     FROM students s
     LEFT JOIN classes c ON c.id = s.class_id
     WHERE s.institution_id = ?
     ORDER BY s.full_name ASC`
  )
    .bind(session.institutionId)
    .all();
  return c.json({ students: rows.results ?? [] });
});

schoolRoutes.post('/students', requirePermission('school:manage_students'), async (c) => {
  const session = c.get('session');
  const body = await c.req.json<{ admissionNo?: string; fullName?: string; classId?: string }>();
  if (!body.admissionNo || !body.fullName) {
    return c.json({ error: 'admissionNo and fullName are required' }, 400);
  }
  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    `INSERT INTO students (id, institution_id, admission_no, full_name, class_id)
     VALUES (?, ?, ?, ?, ?)`
  )
    .bind(id, session.institutionId, body.admissionNo.trim(), body.fullName.trim(), body.classId ?? null)
    .run();

  await writeAuditLog(c.env.DB, {
    institutionId: session.institutionId,
    actorUserId: session.sub,
    actorRole: session.role,
    action: 'student.created',
    resourceType: 'student',
    resourceId: id,
  });

  return c.json({ id }, 201);
});

// Attendance
schoolRoutes.post('/attendance', requirePermission('school:manage_attendance'), async (c) => {
  const session = c.get('session');
  const body = await c.req.json<{
    classId?: string;
    attendanceDate?: string;
    records?: Array<{ studentId: string; status: 'present' | 'absent' | 'late' | 'excused' }>;
  }>();

  if (!body.classId || !body.attendanceDate || !Array.isArray(body.records)) {
    return c.json({ error: 'classId, attendanceDate, and records are required' }, 400);
  }

  const stmts = body.records.map((rec) =>
    c.env.DB.prepare(
      `INSERT INTO attendance_records (id, institution_id, student_id, class_id, attendance_date, status, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(institution_id, student_id, attendance_date) DO UPDATE SET
         status = excluded.status,
         recorded_by = excluded.recorded_by`
    ).bind(
      crypto.randomUUID(),
      session.institutionId,
      rec.studentId,
      body.classId!,
      body.attendanceDate!,
      rec.status,
      session.sub
    )
  );

  if (stmts.length > 0) {
    await c.env.DB.batch(stmts);
  }
  return c.json({ ok: true, recorded: stmts.length });
});

// Fee Invoices & Payments
schoolRoutes.get('/invoices', requirePermission('school:manage_fees'), async (c) => {
  const session = c.get('session');
  const rows = await c.env.DB.prepare(
    `SELECT f.*, s.full_name AS student_name, s.admission_no
     FROM fee_invoices f
     INNER JOIN students s ON s.id = f.student_id
     WHERE f.institution_id = ?
     ORDER BY f.created_at DESC`
  )
    .bind(session.institutionId)
    .all();
  return c.json({ invoices: rows.results ?? [] });
});

schoolRoutes.post('/invoices', requirePermission('school:manage_fees'), async (c) => {
  const session = c.get('session');
  const body = await c.req.json<{
    studentId?: string;
    title?: string;
    amountCents?: number;
    currency?: string;
    dueDate?: string;
  }>();

  if (!body.studentId || !body.title || typeof body.amountCents !== 'number') {
    return c.json({ error: 'studentId, title, and amountCents are required' }, 400);
  }

  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    `INSERT INTO fee_invoices (id, institution_id, student_id, title, amount_cents, currency, due_date)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      session.institutionId,
      body.studentId,
      body.title.trim(),
      body.amountCents,
      body.currency ?? 'USD',
      body.dueDate ?? null
    )
    .run();

  return c.json({ id }, 201);
});

schoolRoutes.post('/invoices/:id/payments', requirePermission('school:manage_fees'), async (c) => {
  const session = c.get('session');
  const invoiceId = c.req.param('id');
  const body = await c.req.json<{ amountCents?: number; method?: string; reference?: string }>();

  if (typeof body.amountCents !== 'number' || body.amountCents <= 0) {
    return c.json({ error: 'Positive amountCents is required' }, 400);
  }

  const invoice = await c.env.DB.prepare(
    `SELECT id, amount_cents, paid_cents FROM fee_invoices WHERE id = ? AND institution_id = ?`
  )
    .bind(invoiceId, session.institutionId)
    .first<{ id: string; amount_cents: number; paid_cents: number }>();

  if (!invoice) {
    return c.json({ error: 'Invoice not found' }, 404);
  }

  const newPaid = invoice.paid_cents + body.amountCents;
  const newStatus = newPaid >= invoice.amount_cents ? 'paid' : 'partial';
  const paymentId = crypto.randomUUID();
  const receiptNo = `RCP-${Date.now().toString(36).toUpperCase()}`;

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO fee_payments (id, institution_id, invoice_id, amount_cents, method, reference, receipt_no)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      paymentId,
      session.institutionId,
      invoiceId,
      body.amountCents,
      body.method ?? 'transfer',
      body.reference ?? paymentId.slice(0, 8),
      receiptNo
    ),
    c.env.DB.prepare(
      `UPDATE fee_invoices SET paid_cents = ?, status = ? WHERE id = ? AND institution_id = ?`
    ).bind(newPaid, newStatus, invoiceId, session.institutionId),
  ]);

  return c.json({ paymentId, receiptNo, status: newStatus, paidCents: newPaid }, 201);
});

// Announcements
schoolRoutes.get('/announcements', async (c) => {
  const session = c.get('session');
  const rows = await c.env.DB.prepare(
    `SELECT id, title, body, audience, created_at FROM announcements
     WHERE institution_id = ? ORDER BY created_at DESC LIMIT 30`
  )
    .bind(session.institutionId)
    .all();
  return c.json({ announcements: rows.results ?? [] });
});

schoolRoutes.post('/announcements', requirePermission('school:manage_academics'), async (c) => {
  const session = c.get('session');
  const body = await c.req.json<{ title?: string; body?: string; audience?: string }>();
  if (!body.title || !body.body) {
    return c.json({ error: 'title and body are required' }, 400);
  }
  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    `INSERT INTO announcements (id, institution_id, title, body, audience, created_by)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(id, session.institutionId, body.title.trim(), body.body.trim(), body.audience ?? 'all', session.sub)
    .run();

  return c.json({ id }, 201);
});
