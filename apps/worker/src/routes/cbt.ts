import { Hono } from 'hono';
import {
  generateCbtSigningKeyPair,
  signExamPackage,
  type CbtAuthoringQuestion,
  type CbtExamPackagePayload,
  type CbtSubmissionInput,
  type SignedCbtPackage,
} from '@school/shared';
import type { AppVariables, Env } from '../env.js';
import { requireAuth, requirePermission, writeAuditLog } from '../middleware/auth.js';
import { buildAnswerKey, buildDeliveryQuestions } from '../lib/cbt-package.js';

export const cbtRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

cbtRoutes.use('*', requireAuth);

cbtRoutes.get('/exams', requirePermission('cbt:author'), async (c) => {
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
    questions?: CbtAuthoringQuestion[];
    publishImmediately?: boolean;
  }>();

  if (!body.title || !Array.isArray(body.questions) || body.questions.length === 0) {
    return c.json({ error: 'title and at least one question are required' }, 400);
  }

  for (const [index, question] of body.questions.entries()) {
    if (!question.id || !question.prompt?.trim() || !Array.isArray(question.options)) {
      return c.json({ error: `Question ${index + 1} is missing a prompt or options` }, 400);
    }
    if (question.options.length < 2 || question.options.some((option) => !String(option).trim())) {
      return c.json({ error: `Question ${index + 1} needs at least two non-empty options` }, 400);
    }
    if (
      !Number.isInteger(question.correctIndex) ||
      question.correctIndex < 0 ||
      question.correctIndex >= question.options.length
    ) {
      return c.json({ error: `Question ${index + 1} has an invalid correct answer` }, 400);
    }
    if (!Number.isFinite(question.points) || question.points <= 0) {
      return c.json({ error: `Question ${index + 1} must be worth at least one point` }, 400);
    }
  }

  const questionIds = new Set(body.questions.map((question) => question.id));
  if (questionIds.size !== body.questions.length) {
    return c.json({ error: 'Question ids must be unique' }, 400);
  }

  const examId = crypto.randomUUID();
  const packageId = crypto.randomUUID();
  const status = body.publishImmediately ? 'published' : 'draft';
  const durationMinutes = Math.max(5, Number(body.durationMinutes ?? 45));

  // The delivered package must never contain the answer key. Students keep the
  // full question text for offline display; the server keeps correctIndex.
  const deliveryQuestions = buildDeliveryQuestions(body.questions);
  const payload: CbtExamPackagePayload = {
    schemaVersion: 1,
    examId,
    institutionId: session.institutionId,
    title: body.title.trim(),
    durationMinutes,
    questions: deliveryQuestions,
    issuedAt: new Date().toISOString(),
  };
  const answerKey = buildAnswerKey(body.questions);

  const { keyId, publicKeyJwk, privateKey } = await generateCbtSigningKeyPair();
  const signature = await signExamPackage(payload, privateKey);

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO cbt_exams (id, institution_id, title, duration_minutes, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).bind(examId, session.institutionId, payload.title, durationMinutes, status, session.sub),
    c.env.DB.prepare(
      `INSERT INTO cbt_packages (id, institution_id, exam_id, schema_version, key_id, public_key_jwk, package_json, answer_key_json, signature)
       VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?)`
    ).bind(
      packageId,
      session.institutionId,
      examId,
      keyId,
      JSON.stringify(publicKeyJwk),
      JSON.stringify(payload),
      JSON.stringify(answerKey),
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

  // Resolve the student record from the authenticated identity. A student can
  // only submit their own exam; staff submissions must reference a student in
  // the same institution.
  let effectiveStudentId = body.studentId;
  if (session.role === 'student') {
    const studentRow = await c.env.DB.prepare(
      `SELECT id FROM students WHERE user_id = ? AND institution_id = ? LIMIT 1`
    )
      .bind(session.sub, session.institutionId)
      .first<{ id: string }>();
    if (!studentRow) {
      return c.json({ error: 'Student record not found for this account' }, 403);
    }
    effectiveStudentId = studentRow.id;
  } else {
    const studentRow = await c.env.DB.prepare(
      `SELECT id FROM students WHERE id = ? AND institution_id = ?`
    )
      .bind(body.studentId, session.institutionId)
      .first<{ id: string }>();
    if (!studentRow) {
      return c.json({ error: 'Student not found in this institution' }, 404);
    }
    effectiveStudentId = studentRow.id;
  }

  // Namespace the client key by student and exam so one student cannot collide
  // with or read another student's submission by guessing a raw key.
  const storageKey = `${effectiveStudentId}:${body.examId}:${body.idempotencyKey}`;

  // Check idempotency key first
  const existing = await c.env.DB.prepare(
    `SELECT id, score, max_score, synced_at FROM cbt_submissions
     WHERE institution_id = ? AND idempotency_key = ?`
  )
    .bind(session.institutionId, storageKey)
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
    `SELECT package_json, answer_key_json FROM cbt_packages
     WHERE exam_id = ? AND institution_id = ?
     ORDER BY created_at DESC LIMIT 1`
  )
    .bind(body.examId, session.institutionId)
    .first<{ package_json: string; answer_key_json: string | null }>();

  if (!pkgRow) {
    return c.json({ error: 'Exam not found in this institution' }, 404);
  }

  // New packages store a private answer key separately. Older packages kept
  // correctIndex inside package_json, so fall back for backwards compatibility.
  const keySource = pkgRow.answer_key_json ?? pkgRow.package_json;
  const key = JSON.parse(keySource) as {
    questions: Array<{ id: string; correctIndex?: number; points: number }>;
  };
  let score = 0;
  let maxScore = 0;
  for (const q of key.questions) {
    maxScore += q.points;
    if (q.correctIndex !== undefined && body.answers[q.id] === q.correctIndex) {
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
      effectiveStudentId,
      storageKey,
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
        effectiveStudentId,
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
