import { Hono } from 'hono';
import { hashPassword } from '@school/shared';
import type { AppVariables, Env } from '../env.js';
import { requireAuth, requirePermission, writeAuditLog } from '../middleware/auth.js';

export const schoolRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

schoolRoutes.use('*', requireAuth);

// Classes — used by student enrolment and attendance
schoolRoutes.get('/classes', requirePermission('school:read_students'), async (c) => {
  const session = c.get('session');
  const rows = await c.env.DB.prepare(
    `SELECT id, name, level_order FROM classes
     WHERE institution_id = ?
     ORDER BY level_order ASC, name ASC`
  )
    .bind(session.institutionId)
    .all();
  return c.json({ classes: rows.results ?? [] });
});

schoolRoutes.post('/classes', requirePermission('school:manage_academics'), async (c) => {
  const session = c.get('session');
  const body = await c.req.json<{ name?: string; levelOrder?: number }>();
  if (!body.name?.trim()) {
    return c.json({ error: 'name is required' }, 400);
  }
  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    `INSERT INTO classes (id, institution_id, name, level_order) VALUES (?, ?, ?, ?)`
  )
    .bind(id, session.institutionId, body.name.trim(), Number(body.levelOrder ?? 1))
    .run();

  await writeAuditLog(c.env.DB, {
    institutionId: session.institutionId,
    actorUserId: session.sub,
    actorRole: session.role,
    action: 'class.created',
    resourceType: 'class',
    resourceId: id,
  });

  return c.json({ id, name: body.name.trim() }, 201);
});

// Students
schoolRoutes.get('/students', requirePermission('school:read_students'), async (c) => {
  const session = c.get('session');
  const rows = await c.env.DB.prepare(
    `SELECT s.id, s.admission_no, s.full_name, s.class_id, s.status, s.user_id, c.name AS class_name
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

  const duplicate = await c.env.DB.prepare(
    `SELECT id FROM students WHERE institution_id = ? AND admission_no = ?`
  )
    .bind(session.institutionId, body.admissionNo.trim())
    .first();
  if (duplicate) {
    return c.json({ error: 'An admission number with that value already exists' }, 409);
  }

  if (body.classId) {
    const classRow = await c.env.DB.prepare(
      `SELECT id FROM classes WHERE id = ? AND institution_id = ?`
    )
      .bind(body.classId, session.institutionId)
      .first();
    if (!classRow) {
      return c.json({ error: 'Class not found in this institution' }, 404);
    }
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

// Provision a portal login for a student or a linked parent
schoolRoutes.post('/students/:id/accounts', requirePermission('school:manage_students'), async (c) => {
  const session = c.get('session');
  const studentId = c.req.param('id');
  const body = await c.req.json<{
    role?: 'student' | 'parent';
    email?: string;
    password?: string;
    fullName?: string;
    relationship?: string;
  }>();

  const role = body.role === 'parent' ? 'parent' : body.role === 'student' ? 'student' : null;
  if (!role || !body.email || !body.password) {
    return c.json({ error: 'role (student or parent), email, and password are required' }, 400);
  }
  if (body.password.length < 8) {
    return c.json({ error: 'Password must be at least 8 characters' }, 400);
  }

  const student = await c.env.DB.prepare(
    `SELECT id, full_name, user_id FROM students WHERE id = ? AND institution_id = ?`
  )
    .bind(studentId, session.institutionId)
    .first<{ id: string; full_name: string; user_id: string | null }>();

  if (!student) {
    return c.json({ error: 'Student not found' }, 404);
  }
  if (role === 'student' && student.user_id) {
    return c.json({ error: 'This student already has a portal login' }, 409);
  }

  const email = body.email.trim().toLowerCase();
  const existing = await c.env.DB.prepare('SELECT id, full_name FROM users WHERE email = ?')
    .bind(email)
    .first<{ id: string; full_name: string }>();

  if (existing) {
    // A parent may already have an account for a sibling. Reuse it and link
    // the new child, but never attach an unrelated existing account.
    if (role !== 'parent') {
      return c.json({ error: 'Email already registered' }, 409);
    }
    const parentMembership = await c.env.DB.prepare(
      `SELECT id FROM memberships WHERE user_id = ? AND institution_id = ? AND role = 'parent' AND status = 'active'`
    )
      .bind(existing.id, session.institutionId)
      .first();
    if (!parentMembership) {
      return c.json({ error: 'Email already registered' }, 409);
    }

    await c.env.DB.prepare(
      `INSERT INTO parent_student_links (id, institution_id, parent_user_id, student_id, relationship)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(institution_id, parent_user_id, student_id) DO NOTHING`
    )
      .bind(
        crypto.randomUUID(),
        session.institutionId,
        existing.id,
        studentId,
        body.relationship?.trim() || 'guardian'
      )
      .run();

    await writeAuditLog(c.env.DB, {
      institutionId: session.institutionId,
      actorUserId: session.sub,
      actorRole: session.role,
      action: 'parent.child_linked',
      resourceType: 'user',
      resourceId: existing.id,
      details: { studentId, email },
    });

    return c.json({
      userId: existing.id,
      email,
      role,
      fullName: existing.full_name,
      linkedExistingAccount: true,
    });
  }

  const userId = crypto.randomUUID();
  const passwordHash = await hashPassword(body.password);
  const fullName =
    role === 'student'
      ? body.fullName?.trim() || student.full_name
      : body.fullName?.trim() || `Parent of ${student.full_name}`;

  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `INSERT INTO users (id, email, full_name, password_hash) VALUES (?, ?, ?, ?)`
    ).bind(userId, email, fullName, passwordHash),
    c.env.DB.prepare(
      `INSERT INTO memberships (id, institution_id, user_id, role) VALUES (?, ?, ?, ?)`
    ).bind(crypto.randomUUID(), session.institutionId, userId, role),
  ];

  if (role === 'student') {
    statements.push(
      c.env.DB.prepare(
        `UPDATE students SET user_id = ? WHERE id = ? AND institution_id = ?`
      ).bind(userId, studentId, session.institutionId)
    );
  } else {
    statements.push(
      c.env.DB.prepare(
        `INSERT INTO parent_student_links (id, institution_id, parent_user_id, student_id, relationship)
         VALUES (?, ?, ?, ?, ?)`
      ).bind(
        crypto.randomUUID(),
        session.institutionId,
        userId,
        studentId,
        body.relationship?.trim() || 'guardian'
      )
    );
  }

  await c.env.DB.batch(statements);

  await writeAuditLog(c.env.DB, {
    institutionId: session.institutionId,
    actorUserId: session.sub,
    actorRole: session.role,
    action: role === 'student' ? 'student.account_created' : 'parent.account_linked',
    resourceType: 'user',
    resourceId: userId,
    details: { studentId, email },
  });

  return c.json({ userId, email, role, fullName }, 201);
});

// Attendance
schoolRoutes.get('/attendance', requirePermission('school:manage_attendance'), async (c) => {
  const session = c.get('session');
  const classId = c.req.query('classId') ?? '';
  const attendanceDate = c.req.query('date') ?? '';

  if (!classId || !attendanceDate) {
    return c.json({ error: 'classId and date are required' }, 400);
  }

  const classRow = await c.env.DB.prepare(
    `SELECT id FROM classes WHERE id = ? AND institution_id = ?`
  )
    .bind(classId, session.institutionId)
    .first();
  if (!classRow) return c.json({ error: 'Class not found in this institution' }, 404);

  const rows = await c.env.DB.prepare(
    `SELECT student_id, status FROM attendance_records
     WHERE institution_id = ? AND class_id = ? AND attendance_date = ?`
  )
    .bind(session.institutionId, classId, attendanceDate)
    .all();
  return c.json({ records: rows.results ?? [] });
});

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

  const statuses = ['present', 'absent', 'late', 'excused'];
  if (body.records.some((record) => !statuses.includes(record.status))) {
    return c.json({ error: 'Each attendance status must be present, absent, late, or excused' }, 400);
  }

  const classRow = await c.env.DB.prepare(
    `SELECT id FROM classes WHERE id = ? AND institution_id = ?`
  )
    .bind(body.classId, session.institutionId)
    .first();
  if (!classRow) {
    return c.json({ error: 'Class not found in this institution' }, 404);
  }

  const studentIds = [...new Set(body.records.map((record) => record.studentId))];
  if (studentIds.length > 0) {
    const placeholders = studentIds.map(() => '?').join(', ');
    const validStudents = await c.env.DB.prepare(
      `SELECT id FROM students WHERE institution_id = ? AND id IN (${placeholders})`
    )
      .bind(session.institutionId, ...studentIds)
      .all<{ id: string }>();
    if ((validStudents.results ?? []).length !== studentIds.length) {
      return c.json({ error: 'One or more students are not in this institution' }, 400);
    }
  }

  const stmts = body.records.map((rec) =>
    c.env.DB.prepare(
      `INSERT INTO attendance_records (id, institution_id, student_id, class_id, attendance_date, status, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(institution_id, student_id, attendance_date) DO UPDATE SET
         status = excluded.status,
         class_id = excluded.class_id,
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
  if (!Number.isFinite(body.amountCents) || body.amountCents <= 0) {
    return c.json({ error: 'amountCents must be a positive number' }, 400);
  }

  const student = await c.env.DB.prepare(
    `SELECT id FROM students WHERE id = ? AND institution_id = ?`
  )
    .bind(body.studentId, session.institutionId)
    .first();
  if (!student) {
    return c.json({ error: 'Student not found in this institution' }, 404);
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
schoolRoutes.get('/announcements', requirePermission('school:read_announcements'), async (c) => {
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
