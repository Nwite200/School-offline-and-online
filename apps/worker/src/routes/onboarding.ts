import { Hono } from 'hono';
import type { AppVariables, Env } from '../env.js';
import { requireAuth, requirePermission, writeAuditLog } from '../middleware/auth.js';

export const onboardingRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

onboardingRoutes.use('*', requireAuth);

export interface OnboardingDraftInput {
  schoolName?: string;
  institutionType?: string;
  country?: string;
  state?: string;
  city?: string;
  address?: string;
  contactEmail?: string;
  contactPhone?: string;
  educationLevels?: string[];
  sessionName?: string;
  termName?: string;
  classes?: string[];
  departments?: string[];
  subjects?: string[];
  logoUrl?: string;
  primaryColor?: string;
  accentColor?: string;
  admissionsSummary?: string;
  aboutContent?: string;
}

export function buildDeterministicSetupPlan(draft: OnboardingDraftInput) {
  return [
    {
      step: 1,
      key: 'identity',
      title: 'School Identity & Location',
      completed: Boolean(draft.schoolName && draft.country && draft.city),
    },
    {
      step: 2,
      key: 'academics',
      title: 'Levels, Sessions & Terms',
      completed: Boolean((draft.educationLevels?.length ?? 0) > 0 && draft.sessionName && draft.termName),
    },
    {
      step: 3,
      key: 'structure',
      title: 'Classes, Departments & Subjects',
      completed: Boolean((draft.classes?.length ?? 0) > 0 && (draft.subjects?.length ?? 0) > 0),
    },
    {
      step: 4,
      key: 'branding',
      title: 'Logo & Visual Theme',
      completed: Boolean(draft.primaryColor || draft.logoUrl),
    },
    {
      step: 5,
      key: 'website_content',
      title: 'Admissions & Public Website Copy',
      completed: Boolean(draft.aboutContent && draft.admissionsSummary),
    },
    {
      step: 6,
      key: 'human_approval',
      title: 'Administrator Review & Approval',
      completed: false,
    },
  ];
}

onboardingRoutes.get('/profile', async (c) => {
  const session = c.get('session');
  const row = await c.env.DB.prepare(
    `SELECT * FROM onboarding_profiles WHERE institution_id = ?`
  )
    .bind(session.institutionId)
    .first();

  if (!row) {
    return c.json({
      profile: {
        institution_id: session.institutionId,
        mode: 'deterministic',
        current_step: 1,
        draft_data_json: '{}',
        setup_plan_json: JSON.stringify(buildDeterministicSetupPlan({})),
        approved_at: null,
      },
    });
  }
  return c.json({ profile: row });
});

onboardingRoutes.post('/draft', requirePermission('website:write_draft'), async (c) => {
  const session = c.get('session');
  const body = await c.req.json<{ currentStep?: number; draft: OnboardingDraftInput }>();
  const draft = body.draft ?? {};
  const plan = buildDeterministicSetupPlan(draft);
  const currentStep = body.currentStep ?? 1;

  await c.env.DB.prepare(
    `INSERT INTO onboarding_profiles (institution_id, mode, current_step, draft_data_json, setup_plan_json, updated_at)
     VALUES (?, 'deterministic', ?, ?, ?, datetime('now'))
     ON CONFLICT(institution_id) DO UPDATE SET
       current_step = excluded.current_step,
       draft_data_json = excluded.draft_data_json,
       setup_plan_json = excluded.setup_plan_json,
       updated_at = datetime('now')`
  )
    .bind(session.institutionId, currentStep, JSON.stringify(draft), JSON.stringify(plan))
    .run();

  await writeAuditLog(c.env.DB, {
    institutionId: session.institutionId,
    actorUserId: session.sub,
    actorRole: session.role,
    action: 'onboarding.draft_saved',
    resourceType: 'onboarding_profile',
    resourceId: session.institutionId,
  });

  return c.json({ ok: true, setupPlan: plan });
});

// Human approval gate: only school_admin (not onboarding_assistant) can approve & apply changes
onboardingRoutes.post('/approve', requirePermission('school:manage_settings'), async (c) => {
  const session = c.get('session');
  const profile = await c.env.DB.prepare(
    `SELECT draft_data_json, approved_at FROM onboarding_profiles WHERE institution_id = ?`
  )
    .bind(session.institutionId)
    .first<{ draft_data_json: string; approved_at: string | null }>();

  if (!profile) {
    return c.json({ error: 'No onboarding draft found to approve' }, 404);
  }
  if (profile.approved_at) {
    return c.json({ error: 'This onboarding plan has already been approved' }, 409);
  }

  const draft = JSON.parse(profile.draft_data_json) as OnboardingDraftInput;
  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `UPDATE institutions
       SET name = COALESCE(NULLIF(?, ''), name),
           institution_type = COALESCE(NULLIF(?, ''), institution_type),
           education_levels_json = ?,
           country = COALESCE(NULLIF(?, ''), country),
           state = COALESCE(NULLIF(?, ''), state),
           city = COALESCE(NULLIF(?, ''), city),
           address = COALESCE(NULLIF(?, ''), address),
           contact_email = COALESCE(NULLIF(?, ''), contact_email),
           contact_phone = COALESCE(NULLIF(?, ''), contact_phone),
           updated_at = datetime('now')
       WHERE id = ?`
    ).bind(
      draft.schoolName ?? '',
      draft.institutionType ?? '',
      JSON.stringify(draft.educationLevels ?? []),
      draft.country ?? '',
      draft.state ?? '',
      draft.city ?? '',
      draft.address ?? '',
      draft.contactEmail ?? '',
      draft.contactPhone ?? '',
      session.institutionId
    ),
    c.env.DB.prepare(
      `UPDATE onboarding_profiles
       SET approved_by = ?, approved_at = datetime('now'), updated_at = datetime('now')
       WHERE institution_id = ?`
    ).bind(session.sub, session.institutionId),
  ];

  if (draft.sessionName) {
    const sessionId = crypto.randomUUID();
    statements.push(
      c.env.DB.prepare(
        `INSERT INTO academic_sessions (id, institution_id, name, is_current) VALUES (?, ?, ?, 1)`
      ).bind(sessionId, session.institutionId, draft.sessionName)
    );
    if (draft.termName) {
      statements.push(
        c.env.DB.prepare(
          `INSERT INTO terms (id, institution_id, session_id, name, is_current) VALUES (?, ?, ?, ?, 1)`
        ).bind(crypto.randomUUID(), session.institutionId, sessionId, draft.termName)
      );
    }
  }

  for (const cls of draft.classes ?? []) {
    statements.push(
      c.env.DB.prepare(`INSERT INTO classes (id, institution_id, name) VALUES (?, ?, ?)`)
        .bind(crypto.randomUUID(), session.institutionId, cls)
    );
  }

  for (const subj of draft.subjects ?? []) {
    statements.push(
      c.env.DB.prepare(`INSERT INTO subjects (id, institution_id, code, name) VALUES (?, ?, ?, ?)`)
        .bind(crypto.randomUUID(), session.institutionId, subj.slice(0, 6).toUpperCase(), subj)
    );
  }

  await c.env.DB.batch(statements);

  await writeAuditLog(c.env.DB, {
    institutionId: session.institutionId,
    actorUserId: session.sub,
    actorRole: session.role,
    action: 'onboarding.approved_by_admin',
    resourceType: 'onboarding_profile',
    resourceId: session.institutionId,
  });

  return c.json({ ok: true, approved: true });
});
