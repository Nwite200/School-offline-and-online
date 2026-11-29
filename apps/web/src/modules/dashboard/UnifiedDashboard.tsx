import { useEffect, useState } from 'react';
import type { SessionClaims } from '@school/shared';

interface DashboardProps {
  session: SessionClaims;
  token: string;
  onLogout: () => void;
}

type DashTab = 'overview' | 'students' | 'attendance' | 'fees' | 'cbt' | 'announcements' | 'admissions' | 'subscription' | 'portals';

interface StudentRow { id: string; admission_no: string; full_name: string; class_name: string | null; status: string; }
interface InvoiceRow { id: string; title: string; amount_cents: number; paid_cents: number; currency: string; status: string; student_name: string; }
interface AnnRow { id: string; title: string; body: string; audience: string; created_at: string; }
interface ExamRow { id: string; title: string; duration_minutes: number; status: string; starts_at: string | null; }
interface SubRow { plan_tier: string; status: string; student_count: number; max_students: number; max_storage_mb: number; }

function formatCurrency(cents: number, currency = 'USD') {
  return (cents / 100).toLocaleString('en-US', { style: 'currency', currency });
}

export function UnifiedDashboard({ session, token, onLogout }: DashboardProps) {
  const [tab, setTab] = useState<DashTab>('overview');
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [announcements, setAnnouncements] = useState<AnnRow[]>([]);
  const [exams, setExams] = useState<ExamRow[]>([]);
  const [sub, setSub] = useState<SubRow | null>(null);
  const [statusMsg, setStatusMsg] = useState('');

  // Student portal state
  const [myExams, setMyExams] = useState<ExamRow[]>([]);
  const [myAnn, setMyAnn] = useState<AnnRow[]>([]);

  const authHeaders = { Authorization: `Bearer ${token}` };
  const canManageStudents = ['school_admin', 'teacher', 'platform_super_admin'].includes(session.role);
  const canManageFees = ['school_admin', 'platform_super_admin'].includes(session.role);
  const canManageAdmissions = ['school_admin', 'admissions_officer', 'platform_super_admin'].includes(session.role);
  const canBilling = ['school_admin', 'platform_super_admin'].includes(session.role);
  const isStudent = session.role === 'student';
  const isParent = session.role === 'parent';

  useEffect(() => {
    if (tab === 'students' && canManageStudents) {
      fetch('/api/school/students', { headers: authHeaders })
        .then(r => r.json()).then((d: { students: StudentRow[] }) => setStudents(d.students ?? [])).catch(() => {});
    }
    if (tab === 'fees' && canManageFees) {
      fetch('/api/school/invoices', { headers: authHeaders })
        .then(r => r.json()).then((d: { invoices: InvoiceRow[] }) => setInvoices(d.invoices ?? [])).catch(() => {});
    }
    if (tab === 'announcements') {
      const url = isStudent ? '/api/portal/student/announcements' : '/api/school/announcements';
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
  }, [tab, session.role]);

  const roleBadgeColor: Record<string, string> = {
    platform_super_admin: '#7c3aed', school_admin: '#0ea5e9',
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
      setTab('overview');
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
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <span style={{ display: 'inline-block', background: roleBadgeColor[session.role] ?? '#374151', color: '#fff', fontSize: '0.72rem', fontWeight: 700, padding: '0.2rem 0.6rem', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
              {session.role.replace(/_/g, ' ')}
            </span>
            <span style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>{session.fullName} · {session.email}</span>
          </div>
        </div>
        <button type="button" className="btn-secondary" onClick={onLogout}>Sign Out</button>
      </div>

      {/* Nav tabs — only show permitted tabs */}
      <nav style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginBottom: '1.5rem' }} aria-label="Dashboard Navigation">
        {tabs.filter(t => t.show).map(t => (
          <button key={t.id} type="button"
            onClick={() => setTab(t.id)}
            style={{
              padding: '0.45rem 0.9rem', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer',
              border: 0, fontFamily: 'var(--font-display)',
              background: tab === t.id ? 'var(--ink)' : 'rgba(10,17,31,0.07)',
              color: tab === t.id ? '#fff' : 'var(--ink)',
            }}
          >{t.label}</button>
        ))}
      </nav>

      {statusMsg && (
        <div className="card-flat" style={{ marginBottom: '1rem', borderLeft: '4px solid var(--cyan-end)', padding: '0.75rem 1rem' }}>{statusMsg}</div>
      )}

      {/* Overview */}
      {tab === 'overview' && (
        <div>
          <div className="grid-3">
            <div className="card-flat">
              <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--ink-muted)', fontWeight: 700 }}>Institution</div>
              <h3 style={{ marginTop: '0.4rem' }}>{session.institutionId.slice(0, 8)}…</h3>
            </div>
            <div className="card-flat">
              <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--ink-muted)', fontWeight: 700 }}>Role</div>
              <h3 style={{ marginTop: '0.4rem' }}>{session.role.replace(/_/g, ' ')}</h3>
            </div>
            <div className="card-flat">
              <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--ink-muted)', fontWeight: 700 }}>Offline CBT</div>
              <h3 style={{ marginTop: '0.4rem' }}>Ready</h3>
              <p style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', margin: '0.2rem 0 0' }}>Web Crypto P-256 · IndexedDB · Auto-Sync</p>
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
        </div>
      )}

      {/* Students */}
      {tab === 'students' && canManageStudents && (
        <div>
          <h3 style={{ marginBottom: '1rem' }}>Students ({students.length})</h3>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--border-subtle)', textAlign: 'left' }}>
                  <th style={{ padding: '0.5rem 0.75rem', fontWeight: 700 }}>Admission No.</th>
                  <th style={{ padding: '0.5rem 0.75rem', fontWeight: 700 }}>Full Name</th>
                  <th style={{ padding: '0.5rem 0.75rem', fontWeight: 700 }}>Class</th>
                  <th style={{ padding: '0.5rem 0.75rem', fontWeight: 700 }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {students.map(s => (
                  <tr key={s.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '0.5rem 0.75rem', fontFamily: 'var(--font-display)', fontWeight: 600 }}>{s.admission_no}</td>
                    <td style={{ padding: '0.5rem 0.75rem' }}>{s.full_name}</td>
                    <td style={{ padding: '0.5rem 0.75rem', color: 'var(--ink-muted)' }}>{s.class_name ?? '—'}</td>
                    <td style={{ padding: '0.5rem 0.75rem' }}>
                      <span className={`pill ${s.status === 'active' ? '' : 'offline'}`}>{s.status}</span>
                    </td>
                  </tr>
                ))}
                {students.length === 0 && (
                  <tr><td colSpan={4} style={{ padding: '1rem', color: 'var(--ink-muted)' }}>No students enrolled yet. Use the Onboarding Assistant or add students via the API.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Attendance */}
      {tab === 'attendance' && canManageStudents && (
        <div>
          <h3>Attendance Manager</h3>
          <p style={{ color: 'var(--ink-muted)', marginTop: '0.5rem', fontSize: '0.9rem' }}>
            Use <code>POST /api/school/attendance</code> with <code>{'{ classId, attendanceDate, records: [{studentId, status}] }'}</code>.<br />
            Duplicate records for the same day are automatically updated (upserted).
          </p>
          <div className="card-flat" style={{ marginTop: '1rem' }}>
            <strong>Quick API Reference</strong>
            <pre style={{ fontSize: '0.78rem', overflow: 'auto', marginTop: '0.5rem', background: '#f0f4f8', padding: '0.75rem' }}>{JSON.stringify({
              endpoint: 'POST /api/school/attendance',
              body: { classId: '<id>', attendanceDate: '2026-11-29', records: [{ studentId: '<id>', status: 'present' }] }
            }, null, 2)}</pre>
          </div>
        </div>
      )}

      {/* Fees */}
      {tab === 'fees' && canManageFees && (
        <div>
          <h3 style={{ marginBottom: '1rem' }}>Fee Invoices ({invoices.length})</h3>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--border-subtle)', textAlign: 'left' }}>
                  <th style={{ padding: '0.5rem 0.75rem', fontWeight: 700 }}>Student</th>
                  <th style={{ padding: '0.5rem 0.75rem', fontWeight: 700 }}>Title</th>
                  <th style={{ padding: '0.5rem 0.75rem', fontWeight: 700 }}>Amount</th>
                  <th style={{ padding: '0.5rem 0.75rem', fontWeight: 700 }}>Paid</th>
                  <th style={{ padding: '0.5rem 0.75rem', fontWeight: 700 }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map(inv => (
                  <tr key={inv.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '0.5rem 0.75rem' }}>{inv.student_name}</td>
                    <td style={{ padding: '0.5rem 0.75rem' }}>{inv.title}</td>
                    <td style={{ padding: '0.5rem 0.75rem' }}>{formatCurrency(inv.amount_cents, inv.currency)}</td>
                    <td style={{ padding: '0.5rem 0.75rem', color: 'var(--ink-muted)' }}>{formatCurrency(inv.paid_cents, inv.currency)}</td>
                    <td style={{ padding: '0.5rem 0.75rem' }}>
                      <span className={`pill ${inv.status === 'paid' ? '' : 'offline'}`}>{inv.status}</span>
                    </td>
                  </tr>
                ))}
                {invoices.length === 0 && (
                  <tr><td colSpan={5} style={{ padding: '1rem', color: 'var(--ink-muted)' }}>No fee invoices yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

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
              <div className="card-flat">No exams yet. Create a signed CBT package using the Offline CBT Runner.</div>
            )}
          </div>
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
        <div>
          <h3>Online Admissions</h3>
          <p style={{ color: 'var(--ink-muted)', fontSize: '0.9rem', marginTop: '0.5rem' }}>
            Public applicants use <code>POST /api/admissions/apply/:cycleId</code> and track via <code>GET /api/admissions/track/:code</code>.
          </p>
          <div className="grid-3" style={{ marginTop: '1rem' }}>
            {['submitted', 'under_review', 'accepted', 'enrolled'].map(st => (
              <div key={st} className="card-flat">
                <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.1em', fontWeight: 700, color: 'var(--ink-muted)' }}>{st.replace('_', ' ')}</div>
                <p style={{ fontSize: '0.88rem', marginTop: '0.3rem' }}>Filter via <code>GET /api/admissions/manage/applications?status={st}</code></p>
              </div>
            ))}
          </div>
        </div>
      )}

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
        <div>
          <h3>{isParent ? 'Parent Portal — My Linked Children' : 'Student Portal'}</h3>
          <p style={{ color: 'var(--ink-muted)', marginTop: '0.5rem', fontSize: '0.9rem' }}>
            {isParent
              ? 'Your children, their attendance, report cards, and fee invoices are only visible to you.'
              : 'Your report cards, attendance, and published exam schedules are strictly private to you.'}
          </p>
          <div className="grid-3" style={{ marginTop: '1rem' }}>
            {isParent && (
              <>
                <div className="card-flat">
                  <strong>Children</strong>
                  <p style={{ fontSize: '0.88rem', color: 'var(--ink-muted)', margin: '0.3rem 0 0' }}>GET /api/portal/parent/children</p>
                </div>
                <div className="card-flat">
                  <strong>Attendance</strong>
                  <p style={{ fontSize: '0.88rem', color: 'var(--ink-muted)', margin: '0.3rem 0 0' }}>GET /api/portal/parent/children/:id/attendance</p>
                </div>
                <div className="card-flat">
                  <strong>Fee Invoices</strong>
                  <p style={{ fontSize: '0.88rem', color: 'var(--ink-muted)', margin: '0.3rem 0 0' }}>GET /api/portal/parent/children/:id/invoices</p>
                </div>
              </>
            )}
            {isStudent && (
              <>
                <div className="card-flat">
                  <strong>My Profile</strong>
                  <p style={{ fontSize: '0.88rem', color: 'var(--ink-muted)', margin: '0.3rem 0 0' }}>GET /api/portal/student/me</p>
                </div>
                <div className="card-flat">
                  <strong>Report Cards</strong>
                  <p style={{ fontSize: '0.88rem', color: 'var(--ink-muted)', margin: '0.3rem 0 0' }}>GET /api/portal/student/report-cards</p>
                </div>
                <div className="card-flat">
                  <strong>CBT Exams</strong>
                  <p style={{ fontSize: '0.88rem', color: 'var(--ink-muted)', margin: '0.3rem 0 0' }}>GET /api/portal/student/exams</p>
                </div>
              </>
            )}
          </div>
        </div>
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
