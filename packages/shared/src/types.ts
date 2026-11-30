export type Role =
  | 'platform_super_admin'
  | 'school_admin'
  | 'teacher'
  | 'student'
  | 'parent'
  | 'admissions_officer'
  | 'onboarding_assistant';

export type PlanTier = 'starter_free' | 'pro' | 'enterprise';

export interface SessionClaims {
  sub: string;
  email: string;
  fullName: string;
  institutionId: string;
  institutionName?: string;
  /** Student record id for role=student (never the user id). */
  studentId?: string;
  role: Role;
  isPlatformSuperAdmin?: boolean;
  supportSessionId?: string;
  exp: number;
}

export interface CbtQuestion {
  id: string;
  prompt: string;
  options: string[];
  /** Only present in authoring payloads and the server-side answer key. */
  correctIndex?: number;
  points: number;
}

export interface CbtAuthoringQuestion extends CbtQuestion {
  correctIndex: number;
}

export interface CbtExamPackagePayload {
  schemaVersion: 1;
  examId: string;
  institutionId: string;
  title: string;
  durationMinutes: number;
  questions: CbtQuestion[];
  issuedAt: string;
}

export interface SignedCbtPackage {
  id: string;
  keyId: string;
  publicKeyJwk: JsonWebKey;
  payload: CbtExamPackagePayload;
  signature: string;
}

export interface CbtSubmissionInput {
  examId: string;
  studentId: string;
  idempotencyKey: string;
  answers: Record<string, number>;
  startedAt: string;
  submittedAt: string;
  auditEvents?: Array<{
    eventType: string;
    metadata?: Record<string, unknown>;
    occurredAt: string;
  }>;
}

export interface WebsiteSection {
  id: string;
  type: 'about' | 'academics' | 'admissions' | 'facilities' | 'news' | 'contact' | 'custom';
  title: string;
  subtitle?: string;
  body: string;
  items?: Array<{ label: string; description: string }>;
  visible: boolean;
}

export interface PublicSchoolProfile {
  institutionId: string;
  name: string;
  slug: string;
  subdomain: string;
  customDomain?: string | null;
  institutionType: string;
  educationLevels: string[];
  country: string;
  state: string;
  city: string;
  address: string;
  contactEmail: string;
  contactPhone: string;
  templateId: string;
  palette: {
    primary: string;
    accent: string;
    surface: string;
    ink: string;
  };
  typography: {
    display: string;
    body: string;
  };
  logoUrl: string;
  hero: {
    headline: string;
    tagline: string;
    ctaLabel: string;
    ctaHref: string;
  };
  sections: WebsiteSection[];
  seo: {
    title: string;
    description: string;
    ogImage?: string;
  };
  publishedAt: string | null;
}
