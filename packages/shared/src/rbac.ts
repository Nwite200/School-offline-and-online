import type { Role } from './types.js';

export type Permission =
  | 'website:read_public'
  | 'website:write_draft'
  | 'website:publish'
  | 'school:manage_settings'
  | 'school:read_students'
  | 'school:manage_students'
  | 'school:read_announcements'
  | 'school:manage_staff'
  | 'school:manage_academics'
  | 'school:manage_attendance'
  | 'school:manage_fees'
  | 'school:manage_grading'
  | 'portal:parent_read_linked'
  | 'portal:student_read_self'
  | 'admissions:review'
  | 'admissions:enrol'
  | 'cbt:author'
  | 'cbt:take_exam'
  | 'cbt:sync_submission'
  | 'onboarding:assist_audited'
  | 'support:grant_session'
  | 'billing:manage';

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  platform_super_admin: [
    'website:read_public',
    'website:write_draft',
    'website:publish',
    'school:manage_settings',
    'school:read_students',
    'school:read_announcements',
    'support:grant_session',
    'billing:manage',
  ],
  school_admin: [
    'website:read_public',
    'website:write_draft',
    'website:publish',
    'school:manage_settings',
    'school:read_students',
    'school:read_announcements',
    'school:manage_students',
    'school:manage_staff',
    'school:manage_academics',
    'school:manage_attendance',
    'school:manage_fees',
    'school:manage_grading',
    'admissions:review',
    'admissions:enrol',
    'cbt:author',
    'cbt:sync_submission',
    'support:grant_session',
    'billing:manage',
  ],
  teacher: [
    'website:read_public',
    'school:read_students',
    'school:read_announcements',
    'school:manage_attendance',
    'school:manage_grading',
    'cbt:author',
    'cbt:sync_submission',
  ],
  student: [
    'website:read_public',
    'portal:student_read_self',
    'cbt:take_exam',
    'cbt:sync_submission',
  ],
  parent: [
    'website:read_public',
    'portal:parent_read_linked',
  ],
  admissions_officer: [
    'website:read_public',
    'admissions:review',
    'admissions:enrol',
  ],
  onboarding_assistant: [
    'website:read_public',
    'website:write_draft',
    'onboarding:assist_audited',
  ],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function getRolePermissions(role: Role): readonly Permission[] {
  return ROLE_PERMISSIONS[role] ?? [];
}
