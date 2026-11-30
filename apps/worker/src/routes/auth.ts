import { Hono } from 'hono';
import {
  getRolePermissions,
  hashPassword,
  signSessionToken,
  verifyPassword,
  type Role,
  type SessionClaims,
} from '@school/shared';
import type { AppVariables, Env } from '../env.js';
import { getJwtSecret, requireAuth, writeAuditLog } from '../middleware/auth.js';

export const authRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

authRoutes.post('/register-school', async (c) => {
  const body = await c.req.json<{
    schoolName?: string;
    institutionType?: string;
    country?: string;
    state?: string;
    city?: string;
    fullName?: string;
    email?: string;
    password?: string;
  }>();

  if (!body.schoolName || !body.email || !body.password || !body.fullName) {
    return c.json({ error: 'schoolName, fullName, email, and password are required' }, 400);
  }
  if (body.password.length < 8) {
    return c.json({ error: 'Password must be at least 8 characters' }, 400);
  }

  const email = body.email.trim().toLowerCase();
  const existingUser = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?')
    .bind(email)
    .first();
  if (existingUser) {
    return c.json({ error: 'Email already registered' }, 409);
  }

  const baseSlug = slugify(body.schoolName) || 'school';
  const uniqueSuffix = crypto.randomUUID().slice(0, 6);
  const slug = `${baseSlug}-${uniqueSuffix}`;
  const institutionId = crypto.randomUUID();
  const userId = crypto.randomUUID();
  const membershipId = crypto.randomUUID();
  const admissionCycleId = crypto.randomUUID();
  const passwordHash = await hashPassword(body.password);

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO institutions (id, name, slug, subdomain, institution_type, country, state, city, contact_email, plan_tier)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'starter_free')`
    ).bind(
      institutionId,
      body.schoolName.trim(),
      slug,
      slug,
      body.institutionType ?? 'secondary',
      body.country ?? '',
      body.state ?? '',
      body.city ?? '',
      email
    ),
    c.env.DB.prepare(
      `INSERT INTO users (id, email, full_name, password_hash) VALUES (?, ?, ?, ?)`
    ).bind(userId, email, body.fullName.trim(), passwordHash),
    c.env.DB.prepare(
      `INSERT INTO memberships (id, institution_id, user_id, role) VALUES (?, ?, ?, 'school_admin')`
    ).bind(membershipId, institutionId, userId),
    c.env.DB.prepare(
      `INSERT INTO website_configs (institution_id, hero_json, sections_json, seo_json)
       VALUES (?, ?, ?, ?)`
    ).bind(
      institutionId,
      JSON.stringify({
        headline: body.schoolName.trim(),
        tagline: 'Empowering students with connected learning and resilient offline-first assessments.',
        ctaLabel: 'Apply Now',
        ctaHref: '#admissions',
      }),
      JSON.stringify([
        {
          id: 'about',
          type: 'about',
          title: 'About Our School',
          body: 'Committed to academic excellence, character, and modern digital readiness.',
          visible: true,
        },
        {
          id: 'academics',
          type: 'academics',
          title: 'Academics & CBT Readiness',
          body: 'Structured curriculum paired with reliable offline-first computer-based testing.',
          visible: true,
        },
      ]),
      JSON.stringify({
        title: `${body.schoolName.trim()} | Official School Portal`,
        description: `Official website and admissions portal for ${body.schoolName.trim()}.`,
      })
    ),
    c.env.DB.prepare(
      `INSERT INTO subscriptions (id, institution_id, plan_tier, status, max_students, max_storage_mb)
       VALUES (?, ?, 'starter_free', 'active', 150, 500)`
    ).bind(crypto.randomUUID(), institutionId),
    c.env.DB.prepare(
      `INSERT INTO admission_cycles (id, institution_id, title, is_open, form_schema_json, created_at)
       VALUES (?, ?, ?, 1, '[]', datetime('now'))`
    ).bind(admissionCycleId, institutionId, `${body.schoolName.trim()} Admissions`),
  ]);

  await writeAuditLog(c.env.DB, {
    institutionId,
    actorUserId: userId,
    actorRole: 'school_admin',
    action: 'school.registered',
    resourceType: 'institution',
    resourceId: institutionId,
  });

  const claims: SessionClaims = {
    sub: userId,
    email,
    fullName: body.fullName.trim(),
    institutionId,
    institutionName: body.schoolName.trim(),
    role: 'school_admin',
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 12,
  };
  const token = await signSessionToken(claims, getJwtSecret(c.env));

  return c.json({ token, session: claims, institution: { id: institutionId, slug, name: body.schoolName.trim() } }, 201);
});

authRoutes.post('/login', async (c) => {
  const body = await c.req.json<{
    email?: string;
    password?: string;
    institutionId?: string;
  }>();

  if (!body.email || !body.password) {
    return c.json({ error: 'email and password are required' }, 400);
  }

  const email = body.email.trim().toLowerCase();
  const user = await c.env.DB.prepare(
    `SELECT id, email, full_name, password_hash, is_platform_super_admin, status FROM users WHERE email = ?`
  )
    .bind(email)
    .first<{
      id: string;
      email: string;
      full_name: string;
      password_hash: string;
      is_platform_super_admin: number;
      status: string;
    }>();

  if (!user || user.status !== 'active') {
    return c.json({ error: 'Invalid credentials' }, 401);
  }

  const valid = await verifyPassword(body.password, user.password_hash);
  if (!valid) {
    return c.json({ error: 'Invalid credentials' }, 401);
  }

  const membershipQuery = body.institutionId
    ? c.env.DB.prepare(
        `SELECT m.institution_id, m.role, i.name AS institution_name
         FROM memberships m
         INNER JOIN institutions i ON i.id = m.institution_id
         WHERE m.user_id = ? AND m.institution_id = ? AND m.status = 'active' LIMIT 1`
      ).bind(user.id, body.institutionId)
    : c.env.DB.prepare(
        `SELECT m.institution_id, m.role, i.name AS institution_name
         FROM memberships m
         INNER JOIN institutions i ON i.id = m.institution_id
         WHERE m.user_id = ? AND m.status = 'active' LIMIT 1`
      ).bind(user.id);

  const membership = await membershipQuery.first<{
    institution_id: string;
    role: Role;
    institution_name: string;
  }>();
  if (!membership) {
    return c.json({ error: 'No active institution membership found' }, 403);
  }

  let studentId: string | undefined;
  if (membership.role === 'student') {
    const student = await c.env.DB.prepare(
      `SELECT id FROM students WHERE user_id = ? AND institution_id = ? LIMIT 1`
    )
      .bind(user.id, membership.institution_id)
      .first<{ id: string }>();
    studentId = student?.id;
  }

  const claims: SessionClaims = {
    sub: user.id,
    email: user.email,
    fullName: user.full_name,
    institutionId: membership.institution_id,
    institutionName: membership.institution_name,
    studentId,
    role: membership.role,
    isPlatformSuperAdmin: user.is_platform_super_admin === 1,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 12,
  };
  const token = await signSessionToken(claims, getJwtSecret(c.env));

  return c.json({
    token,
    session: claims,
    permissions: getRolePermissions(membership.role),
  });
});

authRoutes.get('/me', requireAuth, async (c) => {
  const session = c.get('session');
  return c.json({
    session,
    permissions: getRolePermissions(session.role),
  });
});
