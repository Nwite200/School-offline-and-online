import { Hono } from 'hono';
import {
  generateCbtSigningKeyPair,
  signExamPackage,
  type CbtExamPackagePayload,
  type CbtQuestion,
  type CbtSubmissionInput,
  type SignedCbtPackage,
} from '@school/shared';
import type { AppVariables, Env } from '../env.js';
import { requireAuth, requirePermission, writeAuditLog } from '../middleware/auth.js';

export const cbtRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

cbtRoutes.use('*', requireAuth);

cbtRoutes.get('/exams', async (c) => {
  const session = c.get('session');
  const rows = await c.env.DB.prepare(
    `SELECT id, title, duration_minutes, status, starts_at, ends_at, created_at
     FROM cbt_exams
     WHERE institution_id = ?
     ORDER BY created_at DESC`
  )
    .bind(session.institutionId)
    .all();

  return c.json({ exams: rows.results ?? [] });
});

cbtRoutes.post('/exams', requirePermission('cbt:author'), async (c) => {
  const session = c.get('session');
  const body = await c.req.json<{
    title?: string;
    durationMinutes?: number;
    questions?: CbtQuestion[];
    publishImmediately?: boolean;
  }>();

  if (!body.title || !Array.isArray(body.questions) || body.questions.length === 0) {
    return c.json({ error: 'title and at least one question are required' }, 400);
  }

  const examId = crypto.randomUUID();
  const packageId = crypto.randomUUID();
  const status = body.publishImmediately ? 'published' : 'draft';
  const durationMinutes = Math.max(5, Number(body.durationMinutes ?? 45));

  const payload: CbtExamPackagePayload = {
    schemaVersion: 1,
    examId,
    institutionId: session.institutionId,
    title: body.title.trim(),
    durationMinutes,
    questions: body.questions,
    issuedAt: new Date().toISOString(),
  };

  const { keyId, publicKeyJwk, privateKey } = await generateCbtSigningKeyPair();
  const signature = await signExamPackage(payload, privateKey);

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO cbt_exams (id, institution_id, title, duration_minutes, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).bind(examId, session.institutionId, payload.title, durationMinutes, status, session.sub),
    c.env.DB.prepare(
      `INSERT INTO cbt_packages (id, institution_id, exam_id, schema_version, key_id, public_key_jwk, package_json, signature)
       VALUES (?, ?, ?, 1, ?, ?, ?, ?)`
    ).bind(
      packageId,
      session.institutionId,
      examId,
      keyId,
      JSON.stringify(publicKeyJwk),
      JSON.stringify(payload),
      signature
    ),
  ]);

  await writeAuditLog(c.env.DB, {
    institutionId: session.institutionId,
    actorUserId: session.sub,
    actorRole: session.role,
    action: 'cbt.exam_created',
    resourceType: 'cbt_exam',
    resourceId: examId,
  });

  const signedPackage: SignedCbtPackage = {
    id: packageId,
    keyId,
    publicKeyJwk,
    payload,
    signature,
  };

  return c.json({ examId, signedPackage }, 201);
});

cbtRoutes.get('/exams/:examId/package', async (c) => {
  const session = c.get('session');
  const examId = c.req.param('examId');

  const row = await c.env.DB.prepare(
    `SELECT p.id, p.key_id, p.public_key_jwk, p.package_json, p.signature, e.status
     FROM cbt_packages p
     INNER JOIN cbt_exams e ON e.id = p.exam_id
     WHERE p.exam_id = ? AND p.institution_id = ?
     ORDER BY p.created_at DESC
     LIMIT 1`
  )
    .bind(examId, session.institutionId)
    .first<{
      id: string;
      key_id: string;
      public_key_jwk: string;
      package_json: string;
      signature: string;
      status: string;
    }>();

  if (!row) {
    return c.json({ error: 'Exam package not found' }, 404);
  }
  if (session.role === 'student' && row.status !== 'published') {
    return c.json({ error: 'Exam is not published for students' }, 403);
  }

  const signedPackage: SignedCbtPackage = {
    id: row.id,
    keyId: row.key_id,
    publicKeyJwk: JSON.parse(row.public_key_jwk) as JsonWebKey,
    payload: JSON.parse(row.package_json) as CbtExamPackagePayload,
    signature: row.signature,
  };

  return c.json({ signedPackage });
});

// Idempotent offline submission sync
cbtRoutes.post('/submissions/sync', requirePermission('cbt:sync_submission'), async (c) => {
  const session = c.get('session');
  const body = await c.req.json<CbtSubmissionInput>();

  if (!body.examId || !body.studentId || !body.idempotencyKey || !body.answers) {
    return c.json({ error: 'examId, studentId, idempotencyKey, and answers are required' }, 400);
  }

  // Enforce student-self isolation: a student may only submit their own record
  if (session.role === 'student') {
    const studentRow = await c.env.DB.prepare(
      `SELECT id FROM students WHERE id = ? AND institution_id = ? AND user_id = ?`
    )
      .bind(body.studentId, session.institutionId, session.sub)
      .first();
    if (!studentRow) {
      return c.json({ error: 'Students may only submit their own examinations' }, 403);
    }
  }

  // Check idempotency key first
  const existing = await c.env.DB.prepare(
    `SELECT id, score, max_score, synced_at FROM cbt_submissions
     WHERE institution_id = ? AND idempotency_key = ?`
  )
    .bind(session.institutionId, body.idempotencyKey)
    .first<{ id: string; score: number; max_score: number; synced_at: string }>();

  if (existing) {
    return c.json({
      idempotent: true,
      submissionId: existing.id,
      score: existing.score,
      maxScore: existing.max_score,
      syncedAt: existing.synced_at,
    });
  }

  const pkgRow = await c.env.DB.prepare(
    `SELECT package_json FROM cbt_packages
     WHERE exam_id = ? AND institution_id = ?
     ORDER BY created_at DESC LIMIT 1`
  )
    .bind(body.examId, session.institutionId)
    .first<{ package_json: string }>();

  if (!pkgRow) {
    return c.json({ error: 'Exam not found in this institution' }, 404);
  }

  const pkg = JSON.parse(pkgRow.package_json) as CbtExamPackagePayload;
  let score = 0;
  let maxScore = 0;
  for (const q of pkg.questions) {
    maxScore += q.points;
    if (body.answers[q.id] === q.correctIndex) {
      score += q.points;
    }
  }

  const submissionId = crypto.randomUUID();
  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `INSERT INTO cbt_submissions (id, institution_id, exam_id, student_id, idempotency_key, answers_json, score, max_score, started_at, submitted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      submissionId,
      session.institutionId,
      body.examId,
      body.studentId,
      body.idempotencyKey,
      JSON.stringify(body.answers),
      score,
      maxScore,
      body.startedAt,
      body.submittedAt
    ),
  ];

  for (const ev of body.auditEvents ?? []) {
    statements.push(
      c.env.DB.prepare(
        `INSERT INTO cbt_audit_events (id, institution_id, exam_id, student_id, event_type, metadata_json, occurred_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        crypto.randomUUID(),
        session.institutionId,
        body.examId,
        body.studentId,
        ev.eventType,
        JSON.stringify(ev.metadata ?? {}),
        ev.occurredAt
      )
    );
  }

  await c.env.DB.batch(statements);

  return c.json(
    {
      idempotent: false,
      submissionId,
      score,
      maxScore,
    },
    201
  );
});
