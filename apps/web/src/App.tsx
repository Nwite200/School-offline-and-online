import { useState } from 'react';
import type { SessionClaims } from '@school/shared';
import { SandhillHero } from './modules/public-site/SandhillHero.js';
import { OfflineCbtRunner } from './modules/cbt-runner/OfflineCbtRunner.js';
import { OnboardingAssistant } from './modules/onboarding/OnboardingAssistant.js';
import { UnifiedDashboard } from './modules/dashboard/UnifiedDashboard.js';

type ActiveView = 'showcase' | 'directory' | 'cbt' | 'auth' | 'dashboard' | 'admissions';

interface DirectoryItem {
  institutionId: string;
  name: string;
  slug: string;
  institutionType: string;
  country: string;
  state: string;
  city: string;
  tagline: string;
}

export function App() {
  const [view, setView] = useState<ActiveView>('showcase');
  const [token, setToken] = useState<string | null>(() => sessionStorage.getItem('soa_token'));
  const [session, setSession] = useState<SessionClaims | null>(() => {
    const s = sessionStorage.getItem('soa_session');
    return s ? (JSON.parse(s) as SessionClaims) : null;
  });
  const [directory, setDirectory] = useState<DirectoryItem[]>([]);
  const [countryFilter, setCountryFilter] = useState('');
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [authError, setAuthError] = useState('');
  // Register fields
  const [schoolName, setSchoolName] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [country, setCountry] = useState('');
  const [city, setCity] = useState('');
  // Public admissions
  const [trackingCode, setTrackingCode] = useState('');
  const [trackResult, setTrackResult] = useState<Record<string, unknown> | null>(null);
  const [pubStatus, setPubStatus] = useState('');

  async function directoryLoad(c: string) {
    const qs = c ? `?country=${encodeURIComponent(c)}` : '';
    const r = await fetch(`/api/public/directory${qs}`).then(r => r.json()) as { items: DirectoryItem[] };
    setDirectory(r.items ?? []);
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    const res = await fetch('/api/auth/register-school', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ schoolName, fullName, email, password, country, city }),
    });
    const data = await res.json() as { token: string; session: SessionClaims; error?: string };
    if (!res.ok) { setAuthError(data.error ?? 'Registration failed'); return; }
    sessionStorage.setItem('soa_token', data.token);
    sessionStorage.setItem('soa_session', JSON.stringify(data.session));
    setToken(data.token); setSession(data.session); setView('dashboard');
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json() as { token: string; session: SessionClaims; error?: string };
    if (!res.ok) { setAuthError(data.error ?? 'Login failed'); return; }
    sessionStorage.setItem('soa_token', data.token);
    sessionStorage.setItem('soa_session', JSON.stringify(data.session));
    setToken(data.token); setSession(data.session); setView('dashboard');
  }

  function logout() {
    sessionStorage.clear(); setToken(null); setSession(null); setView('showcase');
  }

  async function publishWebsite() {
    if (!token) return;
    await fetch('/api/website/config', {
      method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ directoryOptIn: true }),
    });
    const res = await fetch('/api/website/publish', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) setPubStatus('Website published and listed in School Discovery Directory.');
  }

  async function trackApplication(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`/api/admissions/track/${encodeURIComponent(trackingCode.trim())}`);
    const d = await res.json() as { application?: Record<string, unknown>; error?: string };
    setTrackResult(d.application ?? { error: d.error ?? 'Not found' });
  }

  return (
    <main id="top" className="sandhill-backdrop">
      <SandhillHero
        brandName="ScholaOS"
        headline="Engage"
        tagline="One connected digital school ecosystem — Sandhill-styled public websites, guided onboarding, offline-first CBT, parent & student portals, and admissions."
        ctaLabel={session ? 'Dashboard' : 'Register Your School'}
        onCtaClick={() => setView(session ? 'dashboard' : 'auth')}
        onOpenDirectory={() => { setView('directory'); void directoryLoad(countryFilter); }}
        onOpenCbt={() => setView('cbt')}
        onOpenPortal={() => setView(session ? 'dashboard' : 'auth')}
      />

      {/* SHOWCASE */}
      {view === 'showcase' && (
        <section className="content-band">
          <h2 style={{ marginBottom: '0.75rem' }}>The Complete Digital School Stack</h2>
          <p style={{ color: 'var(--ink-muted)', maxWidth: '68ch', marginBottom: '1.75rem' }}>
            Cloudflare Workers · D1 · R2 · KV — with a React PWA offline-first CBT runner that keeps working even when internet goes down.
          </p>
          <div className="grid-3">
            {[
              { title: 'School Website Builder', desc: 'Sandhill-inspired templates, SEO metadata, sitemaps, custom domains, opt-in School Discovery Directory. Never exposes student or financial records.' },
              { title: 'AI Onboarding Assistant', desc: 'Deterministic guided setup wizard — no mandatory paid AI API. Collects school identity, academics, branding, and content. Human admin approval required before applying.' },
              { title: 'School Management System', desc: 'Students, staff, classes, attendance, grading, report cards, fees, invoices, payment receipts, calendar, and announcements — all institution-isolated.' },
              { title: 'Parent & Student Portals', desc: 'Parents see only their own linked children\'s results, attendance, and fees. Students see only their own records. Cross-tenant and cross-parent access is impossible by design.' },
              { title: 'Online Admissions', desc: 'Public forms, tracking codes, document uploads, review workflow, admission decisions, and one-click enrolment into the student database.' },
              { title: 'Offline-First CBT', desc: 'ECDSA P-256 signed exam packages, IndexedDB progress recovery, Service Worker caching, idempotent server sync, and audit events — no special hardware needed.' },
            ].map(f => (
              <div key={f.title} className="card-flat">
                <h3 style={{ marginBottom: '0.5rem' }}>{f.title}</h3>
                <p style={{ fontSize: '0.88rem', color: 'var(--ink-muted)', margin: 0 }}>{f.desc}</p>
              </div>
            ))}
          </div>
          <div style={{ marginTop: '1.5rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn-primary" onClick={() => setView('auth')}>Register Your School Free</button>
            <button type="button" className="btn-secondary" onClick={() => setView('cbt')}>Try Offline CBT Runner</button>
            <button type="button" className="btn-secondary" onClick={() => setView('admissions')}>Track an Application</button>
          </div>
        </section>
      )}

      {/* DIRECTORY */}
      {view === 'directory' && (
        <section className="content-band">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
            <h2>School Discovery Directory</h2>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <input type="search" placeholder="Country…" value={countryFilter} onChange={e => setCountryFilter(e.target.value)} style={{ maxWidth: '180px' }} />
              <button type="button" className="btn-primary" onClick={() => void directoryLoad(countryFilter)}>Search</button>
            </div>
          </div>
          <p style={{ color: 'var(--ink-muted)', fontSize: '0.88rem', marginBottom: '1rem' }}>Only schools that have published their website and opted into the directory appear here.</p>
          <div className="grid-3">
            {directory.map(item => (
              <div key={item.institutionId} className="card-flat">
                <span className="pill">{item.institutionType}</span>
                <h3 style={{ marginTop: '0.5rem' }}>{item.name}</h3>
                <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>{[item.city, item.state, item.country].filter(Boolean).join(', ')}</p>
                <p style={{ fontSize: '0.88rem', margin: 0 }}>{item.tagline}</p>
              </div>
            ))}
            {directory.length === 0 && <div className="card-flat">No published schools match. Schools must opt-in to appear.</div>}
          </div>
        </section>
      )}

      {/* OFFLINE CBT */}
      {view === 'cbt' && (
        <OfflineCbtRunner token={token} studentId={session?.sub ?? 'demo-student'} />
      )}

      {/* PUBLIC ADMISSIONS */}
      {view === 'admissions' && (
        <section className="content-band">
          <h2 style={{ marginBottom: '1rem' }}>Online Admissions — Track Your Application</h2>
          <form onSubmit={e => void trackApplication(e)} style={{ display: 'flex', gap: '0.75rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: '220px' }}>
              <label htmlFor="track-code">Application Tracking Code</label>
              <input id="track-code" value={trackingCode} onChange={e => setTrackingCode(e.target.value)} placeholder="APP-XXXXXX" required />
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <button type="submit" className="btn-primary">Track</button>
            </div>
          </form>
          {trackResult && (
            <div className="card-flat">
              {Object.entries(trackResult).map(([k, v]) => (
                <div key={k} style={{ display: 'flex', gap: '0.75rem', padding: '0.4rem 0', borderBottom: '1px solid var(--border-subtle)' }}>
                  <strong style={{ minWidth: '140px', textTransform: 'capitalize', fontSize: '0.84rem' }}>{k.replace(/_/g, ' ')}</strong>
                  <span style={{ fontSize: '0.88rem', color: 'var(--ink-muted)' }}>{String(v)}</span>
                </div>
              ))}
            </div>
          )}
          <p style={{ marginTop: '1.5rem', color: 'var(--ink-muted)', fontSize: '0.88rem' }}>
            To apply: <code>POST /api/admissions/apply/:cycleId</code> with <code>{'{ applicantName, guardianEmail, targetClass, payload }'}</code>
          </p>
        </section>
      )}

      {/* AUTH */}
      {view === 'auth' && !session && (
        <section className="content-band">
          <div style={{ maxWidth: '460px' }}>
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem' }}>
              <button type="button" className={authMode === 'register' ? 'btn-primary' : 'btn-secondary'} onClick={() => setAuthMode('register')}>Register School</button>
              <button type="button" className={authMode === 'login' ? 'btn-primary' : 'btn-secondary'} onClick={() => setAuthMode('login')}>Sign In</button>
            </div>
            {authError && <div className="card-flat" style={{ marginBottom: '1rem', borderLeft: '4px solid var(--coral-accent)', padding: '0.6rem 0.9rem' }}>{authError}</div>}

            {authMode === 'register' ? (
              <form onSubmit={e => void handleRegister(e)} style={{ display: 'grid', gap: '0.85rem' }}>
                <h2>Register Your School — Starter Free</h2>
                {[
                  { id: 'rg-school', label: 'School Name', val: schoolName, set: setSchoolName, type: 'text', req: true },
                  { id: 'rg-name', label: 'Your Full Name', val: fullName, set: setFullName, type: 'text', req: true },
                  { id: 'rg-email', label: 'Email', val: email, set: setEmail, type: 'email', req: true },
                  { id: 'rg-pass', label: 'Password (min 8 chars)', val: password, set: setPassword, type: 'password', req: true },
                  { id: 'rg-country', label: 'Country', val: country, set: setCountry, type: 'text', req: false },
                  { id: 'rg-city', label: 'City', val: city, set: setCity, type: 'text', req: false },
                ].map(f => (
                  <div key={f.id}>
                    <label htmlFor={f.id}>{f.label}</label>
                    <input id={f.id} type={f.type} required={f.req} minLength={f.id === 'rg-pass' ? 8 : undefined}
                      value={f.val} onChange={e => f.set(e.target.value)} />
                  </div>
                ))}
                <button type="submit" className="btn-primary">Create School Workspace</button>
              </form>
            ) : (
              <form onSubmit={e => void handleLogin(e)} style={{ display: 'grid', gap: '0.85rem' }}>
                <h2>Sign In to Your School</h2>
                <div>
                  <label htmlFor="lg-email">Email</label>
                  <input id="lg-email" type="email" required value={email} onChange={e => setEmail(e.target.value)} />
                </div>
                <div>
                  <label htmlFor="lg-pass">Password</label>
                  <input id="lg-pass" type="password" required value={password} onChange={e => setPassword(e.target.value)} />
                </div>
                <button type="submit" className="btn-primary">Sign In</button>
              </form>
            )}
          </div>
        </section>
      )}

      {/* DASHBOARD */}
      {view === 'dashboard' && session && token && (
        <>
          <UnifiedDashboard session={session} token={token} onLogout={logout} />
          {/* Website builder + onboarding below dashboard for admin */}
          {['school_admin', 'platform_super_admin'].includes(session.role) && (
            <section className="content-band" style={{ marginTop: '1rem' }}>
              <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '0.75rem' }}>
                <button type="button" className="btn-primary" onClick={() => void publishWebsite()}>Publish Website &amp; Opt Into Directory</button>
              </div>
              {pubStatus && <p style={{ color: 'var(--ink-muted)' }}>{pubStatus}</p>}
              <OnboardingAssistant token={token} />
            </section>
          )}
        </>
      )}
    </main>
  );
}
