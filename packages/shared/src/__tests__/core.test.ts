import { describe, expect, it } from 'vitest';
import {
  generateCbtSigningKeyPair,
  hasPermission,
  hashPassword,
  signExamPackage,
  signSessionToken,
  verifyExamPackage,
  verifyPassword,
  verifySessionToken,
  type CbtExamPackagePayload,
} from '../index.js';

describe('Offline-First CBT Web Crypto Signing & Verification', () => {
  it('verifies an untampered signed CBT package and rejects tampered payloads', async () => {
    const { publicKeyJwk, privateKey } = await generateCbtSigningKeyPair();
    const payload: CbtExamPackagePayload = {
      schemaVersion: 1,
      examId: 'exam-001',
      institutionId: 'inst-001',
      title: 'Physics Term 1',
      durationMinutes: 45,
      issuedAt: '2026-11-29T00:00:00.000Z',
      questions: [
        {
          id: 'q1',
          prompt: 'SI unit of force?',
          options: ['Newton', 'Joule', 'Watt', 'Pascal'],
          correctIndex: 0,
          points: 5,
        },
      ],
    };

    const signature = await signExamPackage(payload, privateKey);
    expect(await verifyExamPackage(payload, signature, publicKeyJwk)).toBe(true);

    const tampered: CbtExamPackagePayload = {
      ...payload,
      questions: [{ ...payload.questions[0], correctIndex: 2 }],
    };
    expect(await verifyExamPackage(tampered, signature, publicKeyJwk)).toBe(false);
  });
});

describe('Auth Crypto (PBKDF2 & Session Tokens)', () => {
  it('hashes and verifies passwords correctly', async () => {
    const hash = await hashPassword('StrongPass#2026');
    expect(await verifyPassword('StrongPass#2026', hash)).toBe(true);
    expect(await verifyPassword('WrongPass', hash)).toBe(false);
  });

  it('signs, verifies, and rejects expired or wrong-secret session tokens', async () => {
    const secret = 'test-secret-key';
    const validToken = await signSessionToken(
      {
        sub: 'user-1',
        email: 'admin@school.edu',
        fullName: 'Ada Admin',
        institutionId: 'inst-1',
        role: 'school_admin',
        exp: Math.floor(Date.now() / 1000) + 3600,
      },
      secret
    );

    const claims = await verifySessionToken(validToken, secret);
    expect(claims?.institutionId).toBe('inst-1');
    expect(claims?.role).toBe('school_admin');
    expect(await verifySessionToken(validToken, 'other-secret')).toBeNull();

    const expiredToken = await signSessionToken(
      {
        sub: 'user-1',
        email: 'admin@school.edu',
        fullName: 'Ada Admin',
        institutionId: 'inst-1',
        role: 'school_admin',
        exp: Math.floor(Date.now() / 1000) - 10,
      },
      secret
    );
    expect(await verifySessionToken(expiredToken, secret)).toBeNull();
  });
});

describe('RBAC 7-Role Permissions Matrix', () => {
  it('enforces strict role boundaries', () => {
    expect(hasPermission('student', 'cbt:take_exam')).toBe(true);
    expect(hasPermission('student', 'cbt:sync_submission')).toBe(true);
    expect(hasPermission('student', 'website:publish')).toBe(false);
    expect(hasPermission('student', 'school:manage_fees')).toBe(false);

    expect(hasPermission('parent', 'portal:parent_read_linked')).toBe(true);
    expect(hasPermission('parent', 'cbt:author')).toBe(false);

    expect(hasPermission('onboarding_assistant', 'onboarding:assist_audited')).toBe(true);
    expect(hasPermission('onboarding_assistant', 'website:write_draft')).toBe(true);
    expect(hasPermission('onboarding_assistant', 'website:publish')).toBe(false);

    expect(hasPermission('school_admin', 'website:publish')).toBe(true);
    expect(hasPermission('school_admin', 'support:grant_session')).toBe(true);

    expect(hasPermission('teacher', 'school:read_students')).toBe(true);
    expect(hasPermission('teacher', 'school:manage_students')).toBe(false);
    expect(hasPermission('teacher', 'cbt:sync_submission')).toBe(true);
    expect(hasPermission('teacher', 'school:read_announcements')).toBe(true);
    expect(hasPermission('parent', 'school:read_announcements')).toBe(false);
    expect(hasPermission('parent', 'cbt:sync_submission')).toBe(false);
  });
});
