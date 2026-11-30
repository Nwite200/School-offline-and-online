import { useEffect, useState } from 'react';
import type { SessionClaims } from '@school/shared';
import { AdmissionsManager } from '../admissions/AdmissionsManager.js';
import { WebsiteBuilder } from '../website/WebsiteBuilder.js';
import { OnboardingAssistant } from '../onboarding/OnboardingAssistant.js';
import { ExamComposer } from '../cbt-author/ExamComposer.js';
import { StudentDirectory } from '../school/StudentDirectory.js';
import { FeeManager } from '../school/FeeManager.js';
import { AttendanceManager } from '../school/AttendanceManager.js';
import { PortalView } from '../portal/PortalView.js';

interface DashboardProps {
  session: SessionClaims;
  token: string;
  onLogout: () => void;
}

type DashTab = 'overview' | 'students' | 'attendance' | 'fees' | 'cbt' | 'announcements' | 'admissions' | 'website' | 'setup' | 'subscription' | 'portals';

interface AnnRow { id: string; title: string; body: string; audience: string; created_at: string; }
interface ExamRow { id: string; title: string; duration_minutes: number; status: string; starts_at: string | null; }
interface SubRow { plan_tier: string; status: string; student_count: number; max_students: number; max_storage_mb: number; }
interface InvoiceRow { amount_cents: number; paid_cents: number; currency: string; }
interface OverviewData {
  schoolName: string;
  students: number;
  exams: number;
  publishedExams: number;
  invoices: number;
  outstandingCents: number;
  currency: string;
  announcements: number;
  websitePublished: boolean;
  openCycles: number;
}

function formatMoney(cents: number, currency = 'USD') {
  return (cents / 100).toLocaleString('en-US', { style: 'currency', currency });
}

export function UnifiedDashboard({ session, token, onLogout }: DashboardProps) {
  const [tab, setTab] = useState<DashTab>('overview');
  const [announcements, setAnnouncements] = useState<AnnRow[]>([]);
  const [exams, setExams] = useState<ExamRow[]>([]);
  const [sub, setSub] = useState<SubRow | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [cbtReload, setCbtReload] = useState(0);
  const [overview, setOverview] = useState<OverviewData | null>(null);

  // Student portal state
  const [myExams, setMyExams] = useState<ExamRow[]>([]);
  const [myAnn, setMyAnn] = useState<AnnRow[]>([]);

  const authHeaders = { Authorization: `Bearer ${token}` };
  const canManageStudents = ['school_admin', 'teacher', 'platform_super_admin'].includes(session.role);
  const canManageFees = ['school_admin', 'platform_super_admin'].includes(session.role);
  const canManageAdmissions = ['school_admin', 'admissions_officer', 'platform_super_admin'].includes(session.role);
  const canBilling = ['school_admin', 'platform_super_admin'].includes(session.role);
  const canBuildWebsite = ['school_admin', 'platform_super_admin'].includes(session.role);
  const canAuthorCbt = ['school_admin', 'platform_super_admin', 'teacher'].includes(session.role);
  const isStudent = session.role === 'student';
  const isParent = session.role === 'parent';

  useEffect(() => {
    if (tab === 'announcements') {
      const url = isStudent
        ? '/api/portal/student/announcements'
        : isParent
          ? '/api/portal/parent/announcements'
          : '/api/school/announcements';
      fetch(url, { headers: authHeaders })
        .then(r => r.json()).then((d: { announcements: AnnRow[] }) => setAnnouncements(d.announcements ?? [])).catch(() => {});
    }
    if (tab === 'cbt') {
      if (isStudent) {
        fetch('/api/portal/student/exams', { headers: authHeaders })
          .then(r => r.json()).then((d: { exams: ExamRow[] }) => setMyExams(d.exams ?? [])).catch(() => {});
      } else {
        fetch('/api/cbt/exams', { headers: authHeaders })
          .then(r => r.json()).then((d: { exams: ExamRow[] }) => setExams(d.exams ?? [])).catch(() => {});
      }
    }
    if (tab === 'subscription' && canBilling) {
      fetch('/api/billing/subscription', { headers: authHeaders })
        .then(r => r.json()).then((d: { subscription: SubRow }) => setSub(d.subscription)).catch(() => {});
    }
    if (tab === 'overview' && isStudent) {
      fetch('/api/portal/student/announcements', { headers: authHeaders })
        .then(r => r.json()).then((d: { announcements: AnnRow[] }) => setMyAnn(d.announcements ?? [])).catch(() => {});
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, session.role, cbtReload]);

  useEffect(() => {
    if (tab !== 'overview' || isStudent || isParent) return;
    let cancelled = false;
    const headers = { Authorization: `Bearer ${token}` };

    (async () => {
      const [studentsRes, examsRes, announcementsRes, invoicesRes, websiteRes, cyclesRes] =
        await Promise.all([
          fetch('/api/school/students', { headers }),
          fetch('/api/cbt/exams', { headers }),
          fetch('/api/school/announcements', { headers }),
          canManageFees ? fetch('/api/school/invoices', { headers }) : Promise.resolve(null),
          canBuildWebsite ? fetch('/api/website/config', { headers }) : Promise.resolve(null),
          canManageAdmissions
            ? fetch('/api/admissions/manage/cycles', { headers })
            : Promise.resolve(null),
        ]);

      if (cancelled) return;

      const studentsData = studentsRes.ok
        ? ((await studentsRes.json()) as { students: unknown[] })
        : { students: [] };
      const examsData = examsRes.ok
        ? ((await examsRes.json()) as { exams: ExamRow[] })
        : { exams: [] };
      const announcementsData = announcementsRes.ok
        ? ((await announcementsRes.json()) as { announcements: unknown[] })
        : { announcements: [] };
      const invoicesData =
        invoicesRes && invoicesRes.ok
          ? ((await invoicesRes.json()) as { invoices: InvoiceRow[] })
          : { invoices: [] };
      const websiteData =
        websiteRes && websiteRes.ok
          ? ((await websiteRes.json()) as { config: { is_published: number; name?: string } })
          : null;
      const cyclesData =
        cyclesRes && cyclesRes.ok
          ? ((await cyclesRes.json()) as { cycles: Array<{ is_open: number }> })
          : { cycles: [] };

      const invoiceRows = invoicesData.invoices ?? [];
      const currency = invoiceRows[0]?.currency ?? 'USD';

      setOverview({
        schoolName: websiteData?.config?.name ?? '',
        students: studentsData.students?.length ?? 0,
        exams: examsData.exams?.length ?? 0,
        publishedExams: (examsData.exams ?? []).filter((exam) => exam.status === 'published').length,
        invoices: invoiceRows.length,
        outstandingCents: invoiceRows.reduce(
          (sum, invoice) => sum + Math.max(0, invoice.amount_cents - invoice.paid_cents),
          0,
        ),
        currency,
        announcements: announcementsData.announcements?.length ?? 0,
        websitePublished: websiteData?.config?.is_published === 1,
        openCycles: (cyclesData.cycles ?? []).filter((cycle) => cycle.is_open === 1).length,
      });
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, session.role]);

  const roleBadgeColor: Record<string, string> = {
    platform_super_admin: '#7c3aed', school_admin: '#1E3A5F',
    teacher: '#059669', student: '#d97706', parent: '#db2777',
    admissions_officer: '#dc2626', onboarding_assistant: '#6366f1',
  };

  const tabs: Array<{ id: DashTab; label: string; show: boolean }> = [
    { id: 'overview', label: 'Overview', show: true },
    { id: 'students', label: 'Students', show: canManageStudents },
    { id: 'attendance', label: 'Attendance', show: canManageStudents },
    { id: 'fees', label: 'Fees & Invoices', show: canManageFees },
    { id: 'cbt', label: isStudent ? 'My Exams' : 'CBT Exams', show: !isParent },
    { id: 'announcements', label: 'Announcements', show: true },
    { id: 'admissions', label: 'Admissions', show: canManageAdmissions },
    { id: 'website', label: 'Website', show: canBuildWebsite },
    { id: 'setup', label: 'Setup', show: canBuildWebsite },
    { id: 'subscription', label: 'Subscription', show: canBilling },
    { id: 'portals', label: isParent ? 'My Children' : 'Portals', show: isStudent || isParent },
  ];

  async function postAnnouncement(title: string, body: string, audience: string) {
    const res = await fetch('/api/school/announcements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({ title, body, audience }),
    });
    if (res.ok) {
      setStatusMsg('Announcement posted.');
      const refreshed = (await fetch('/api/school/announcements', { headers: authHeaders }).then(
        (r) => r.json(),
      )) as { announcements: AnnRow[] };
      setAnnouncements(refreshed.announcements ?? []);
      setTab('announcements');
    }
  }

  async function upgradePlan(tier: 'pro' | 'enterprise') {
    const res = await fetch('/api/billing/upgrade', {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({ planTier: tier }),
    });
    if (res.ok) {
      setStatusMsg(`Upgraded to ${tier}!`);
      const d = await fetch('/api/billing/subscription', { headers: authHeaders }).then(r => r.json()) as { subscription: SubRow };
      setSub(d.subscription);
    }
  }

  async function exportData() {
    const res = await fetch('/api/billing/export', { headers: authHeaders });
    const data = await res.json();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `school-export-${Date.now()}.json`; a.click();
    setStatusMsg('Data export downloaded.');
  }

  return (
    <section className="content-band" aria-label="Unified Dashboard">
      {/* Top bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1.5rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '1rem' }}>
        <div>
          <h2 style={{ marginBottom: '0.25rem' }}>School Dashboard</h2>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-block', background: roleBadgeColor[session.role] ?? '#374151', color: '#fff', fontSize: '0.72rem', fontWeight: 700, padding: '0.2rem 0.6rem', letterSpacing: '0.08em', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>
              {session.role.replace(/_/g, ' ')}
            </span>
            <span style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>{session.fullName} · {session.email}</span>
          </div>
        </div>
        <button type="button" className="btn-secondary" onClick={onLogout}>Sign Out</button>
      </div>

      {/* Nav tabs — only show permitted tabs */}
      <nav className="en-tab-bar" aria-label="Dashboard Navigation">
        {tabs.filter(t => t.show).map(t => (
          <button key={t.id} type="button"
            onClick={() => setTab(t.id)}
            className={`en-tab-btn${tab === t.id ? ' active' : ''}`}
            aria-current={tab === t.id ? 'page' : undefined}
          >{t.label}</button>
        ))}
      </nav>

      {statusMsg && (
        <div className="en-alert" style={{ marginTop: 0 }}>{statusMsg}</div>
      )}

      {/* Overview */}
      {tab === 'overview' && (
        <div>
          {!isStudent && !isParent ? (
            <>
              <div className="en-overview-stats">
                <button type="button" className="en-overview-stat" onClick={() => setTab('students')}>
                  <span>Students</span>
                  <strong>{overview ? overview.students : '—'}</strong>
                  <small>enrolled records</small>
                </button>
                <button type="button" className="en-overview-stat" onClick={() => setTab('cbt')}>
                  <span>CBT exams</span>
                  <strong>{overview ? overview.exams : '—'}</strong>
                  <small>{overview ? `${overview.publishedExams} published` : 'signed packages'}</small>
                </button>
                <button type="button" className="en-overview-stat" onClick={() => setTab('fees')}>
                  <span>Outstanding fees</span>
                  <strong>
                    {overview
                      ? formatMoney(overview.outstandingCents, overview.currency)
                      : '—'}
                  </strong>
                  <small>{overview ? `${overview.invoices} invoice${overview.invoices === 1 ? '' : 's'}` : 'fee records'}</small>
                </button>
                <button
                  type="button"
                  className="en-overview-stat"
                  onClick={() => setTab('announcements')}
                >
                  <span>Announcements</span>
                  <strong>{overview ? overview.announcements : '—'}</strong>
                  <small>posted notices</small>
                </button>
              </div>

              <div className="en-overview-grid">
                <section className="en-panel">
                  <h3 className="en-panel__title">Setup progress</h3>
                  <ul className="en-checklist">
                    {[
                      {
                        label: 'Publish your public website',
                        done: overview?.websitePublished ?? false,
                        action: () => setTab('website'),
                      },
                      {
                        label: 'Open an admission cycle',
                        done: (overview?.openCycles ?? 0) > 0,
                        action: () => setTab('admissions'),
                      },
                      {
                        label: 'Add your first students',
                        done: (overview?.students ?? 0) > 0,
                        action: () => setTab('students'),
                      },
                      {
                        label: 'Create a signed CBT exam',
                        done: (overview?.exams ?? 0) > 0,
                        action: () => setTab('cbt'),
                      },
                    ].map((item) => (
                      <li key={item.label} className={item.done ? 'done' : ''}>
                        <span className="en-checklist__mark" aria-hidden="true">
                          {item.done ? '✓' : '○'}
                        </span>
                        <span>{item.label}</span>
                        {!item.done && (
                          <button type="button" className="en-link-btn" onClick={item.action}>
                            Start
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="en-panel">
                  <h3 className="en-panel__title">Workspace</h3>
                  <dl className="en-workspace-list">
                    <div>
                      <dt>Institution</dt>
                      <dd>
                        {overview?.schoolName ||
                          session.institutionName ||
                          `${session.institutionId.slice(0, 8)}…`}
                      </dd>
                    </div>
                    <div>
                      <dt>Role</dt>
                      <dd>{session.role.replace(/_/g, ' ')}</dd>
                    </div>
                    <div>
                      <dt>Offline CBT</dt>
                      <dd>Ready · P-256 · IndexedDB</dd>
                    </div>
                    <div>
                      <dt>Public website</dt>
                      <dd>{overview?.websitePublished ? 'Published' : 'Draft / unpublished'}</dd>
                    </div>
                  </dl>
                  {canBuildWebsite && (
                    <button
                      type="button"
                      className="btn-outline-gold"
                      style={{ marginTop: '0.9rem' }}
                      onClick={() => setTab('website')}
                    >
                      Open website builder →
                    </button>
                  )}
                </section>
              </div>
            </>
          ) : (
            <>
              <div className="grid-3">
                <div className="card-flat">
                  <div className="en-kicker">Role</div>
                  <h3 style={{ marginTop: '0.4rem' }}>{session.role.replace(/_/g, ' ')}</h3>
                </div>
                <div className="card-flat">
                  <div className="en-kicker">Offline CBT</div>
                  <h3 style={{ marginTop: '0.4rem' }}>Ready</h3>
                  <p className="en-muted" style={{ margin: '0.2rem 0 0', fontSize: '0.82rem' }}>
                    Web Crypto P-256 · IndexedDB · Auto-Sync
                  </p>
                </div>
                <div className="card-flat">
                  <div className="en-kicker">{isParent ? 'Children' : 'Report cards'}</div>
                  <h3 style={{ marginTop: '0.4rem' }}>
                    {isParent ? 'Linked records' : 'Published results'}
                  </h3>
                  <button
                    type="button"
                    className="en-link-btn"
                    style={{ marginTop: '0.4rem' }}
                    onClick={() => setTab('portals')}
                  >
                    Open {isParent ? 'parent' : 'student'} portal →
                  </button>
                </div>
              </div>
              {isStudent && myAnn.length > 0 && (
                <div style={{ marginTop: '1.25rem' }}>
                  <h3>Latest Announcements</h3>
                  {myAnn.slice(0, 3).map(a => (
                    <div key={a.id} className="card-flat" style={{ marginTop: '0.6rem' }}>
                      <strong>{a.title}</strong>
                      <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem', color: 'var(--ink-muted)' }}>{a.body}</p>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Students */}
      {tab === 'students' && canManageStudents && (
        <StudentDirectory
          token={token}
          canManage={['school_admin', 'platform_super_admin'].includes(session.role)}
        />
      )}

      {/* Attendance */}
      {tab === 'attendance' && canManageStudents && (
        <AttendanceManager
          token={token}
          canManage={['school_admin', 'platform_super_admin', 'teacher'].includes(session.role)}
        />
      )}

      {/* Fees */}
      {tab === 'fees' && canManageFees && <FeeManager token={token} />}

      {/* CBT Exams */}
      {tab === 'cbt' && !isParent && (
        <div>
          <h3 style={{ marginBottom: '1rem' }}>{isStudent ? 'Published Exams' : 'All CBT Exams'}</h3>
          <div className="grid-3">
            {(isStudent ? myExams : exams).map(ex => (
              <div key={ex.id} className="card-flat">
                <span className={`pill ${ex.status === 'published' ? '' : 'offline'}`}>{ex.status}</span>
                <h4 style={{ margin: '0.5rem 0 0.25rem' }}>{ex.title}</h4>
                <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)', margin: 0 }}>{ex.duration_minutes} min</p>
              </div>
            ))}
            {(isStudent ? myExams : exams).length === 0 && (
              <div className="card-flat">No exams yet. Create a signed CBT package using the exam composer below.</div>
            )}
          </div>
          {canAuthorCbt && (
            <div style={{ marginTop: '1.25rem' }}>
              <ExamComposer token={token} onCreated={() => setCbtReload((n) => n + 1)} />
            </div>
          )}
        </div>
      )}

      {/* Announcements */}
      {tab === 'announcements' && (
        <div>
          {canManageStudents && (
            <AnnouncementForm onPost={postAnnouncement} />
          )}
          <h3 style={{ margin: '1.25rem 0 0.75rem' }}>Announcements</h3>
          {announcements.map(a => (
            <div key={a.id} className="card-flat" style={{ marginBottom: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{a.title}</strong>
                <span className="pill">{a.audience}</span>
              </div>
              <p style={{ margin: '0.35rem 0 0', fontSize: '0.9rem', color: 'var(--ink-muted)' }}>{a.body}</p>
              <p style={{ margin: '0.35rem 0 0', fontSize: '0.76rem', color: 'rgba(10,17,31,0.4)' }}>{new Date(a.created_at).toLocaleDateString()}</p>
            </div>
          ))}
          {announcements.length === 0 && <p style={{ color: 'var(--ink-muted)' }}>No announcements yet.</p>}
        </div>
      )}

      {/* Admissions */}
      {tab === 'admissions' && canManageAdmissions && (
        <AdmissionsManager token={token} />
      )}

      {/* Website Builder */}
      {tab === 'website' && canBuildWebsite && <WebsiteBuilder token={token} />}

      {/* Guided Setup */}
      {tab === 'setup' && canBuildWebsite && <OnboardingAssistant token={token} />}

      {/* Subscription */}
      {tab === 'subscription' && canBilling && (
        <div>
          <h3 style={{ marginBottom: '1rem' }}>Subscription & Usage</h3>
          {sub && (
            <div className="grid-3" style={{ marginBottom: '1.25rem' }}>
              <div className="card-flat">
                <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--ink-muted)', fontWeight: 700 }}>Plan</div>
                <h3 style={{ marginTop: '0.4rem' }}>{sub.plan_tier}</h3>
                <span className={`pill ${sub.status === 'active' ? '' : 'offline'}`}>{sub.status}</span>
              </div>
              <div className="card-flat">
                <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--ink-muted)', fontWeight: 700 }}>Students</div>
                <h3 style={{ marginTop: '0.4rem' }}>{sub.student_count} / {sub.max_students}</h3>
                <div style={{ marginTop: '0.5rem', background: 'rgba(10,17,31,0.1)', height: '6px' }}>
                  <div style={{ background: 'var(--cyan-end)', height: '100%', width: `${Math.min(100, (sub.student_count / sub.max_students) * 100).toFixed(1)}%` }} />
                </div>
              </div>
              <div className="card-flat">
                <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--ink-muted)', fontWeight: 700 }}>Storage</div>
                <h3 style={{ marginTop: '0.4rem' }}>{sub.max_storage_mb >= 10000 ? `${(sub.max_storage_mb / 1000).toFixed(0)} GB` : `${sub.max_storage_mb} MB`}</h3>
              </div>
            </div>
          )}
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            {sub?.plan_tier === 'starter_free' && (
              <>
                <button type="button" className="btn-primary" onClick={() => void upgradePlan('pro')}>Upgrade to Pro</button>
                <button type="button" className="btn-secondary" onClick={() => void upgradePlan('enterprise')}>Upgrade to Enterprise</button>
              </>
            )}
            {sub?.plan_tier !== 'starter_free' && (
              <button type="button" className="btn-secondary" onClick={async () => {
                await fetch('/api/billing/downgrade', { method: 'POST', headers: authHeaders });
                setStatusMsg('Downgraded to Starter Free.');
                const d = await fetch('/api/billing/subscription', { headers: authHeaders }).then(r => r.json()) as { subscription: SubRow };
                setSub(d.subscription);
              }}>Downgrade to Free</button>
            )}
            <button type="button" className="btn-secondary" onClick={() => void exportData()}>Export My Data (JSON)</button>
          </div>
        </div>
      )}

      {/* Parent / Student Portals */}
      {tab === 'portals' && (isStudent || isParent) && (
        <PortalView token={token} role={session.role} />
      )}
    </section>
  );
}

function AnnouncementForm({ onPost }: { onPost: (title: string, body: string, audience: string) => void }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState('all');

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (title && body) { onPost(title, body, audience); setTitle(''); setBody(''); } }}
      style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '0.75rem', alignItems: 'end' }}>
      <div>
        <label htmlFor="ann-title">Title</label>
        <input id="ann-title" required value={title} onChange={e => setTitle(e.target.value)} />
      </div>
      <div>
        <label htmlFor="ann-body">Message</label>
        <input id="ann-body" required value={body} onChange={e => setBody(e.target.value)} />
      </div>
      <div>
        <label htmlFor="ann-audience">Audience</label>
        <select id="ann-audience" value={audience} onChange={e => setAudience(e.target.value)}>
          <option value="all">All</option>
          <option value="students">Students</option>
          <option value="parents">Parents</option>
          <option value="staff">Staff</option>
        </select>
      </div>
      <button type="submit" className="btn-primary" style={{ gridColumn: '1 / -1', justifySelf: 'start' }}>Post Announcement</button>
    </form>
  );
}
