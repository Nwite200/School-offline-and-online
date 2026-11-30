import { useEffect, useState } from 'react';
import type { SessionClaims } from '@school/shared';
import { EduHero } from './modules/public-site/EduHero.js';
import { EduNav } from './modules/public-site/EduNav.js';
import {
  EduAioSection,
  EduCtaBand,
  EduFeatureBar,
  EduFooter,
  EduHowItWorks,
  EduPrinciplesSection,
  EduStagesSection,
  EduStatsBar,
} from './modules/public-site/EduLandingSections.js';
import { PublicSchoolSite } from './modules/public-site/PublicSchoolSite.js';
import { OfflineCbtRunner } from './modules/cbt-runner/OfflineCbtRunner.js';
import { UnifiedDashboard } from './modules/dashboard/UnifiedDashboard.js';
import { parseHashRoute, routeToHash, type AppRoute, type AppView } from './lib/routing.js';

interface DirectoryItem {
  institutionId: string;
  name: string;
  slug: string;
  institutionType: string;
  educationLevels?: string[];
  country: string;
  state: string;
  city: string;
  tagline: string;
}

export function App() {
  const [route, setRoute] = useState<AppRoute>(() => parseHashRoute(window.location.hash));
  const [token, setToken] = useState<string | null>(() => sessionStorage.getItem('soa_token'));
  const [session, setSession] = useState<SessionClaims | null>(() => {
    const stored = sessionStorage.getItem('soa_session');
    return stored ? (JSON.parse(stored) as SessionClaims) : null;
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
  const [trackError, setTrackError] = useState('');

  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash;
      // Ignore in-page anchors (for example on a public school website).
      if (hash && !hash.startsWith('#/')) return;
      setRoute(parseHashRoute(hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [route.view, route.slug]);

  useEffect(() => {
    if (route.view === 'directory') void directoryLoad(countryFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.view]);

  function navigate(view: AppView, slug?: string) {
    const hash = routeToHash(view, slug);
    if (window.location.hash === hash) {
      setRoute(parseHashRoute(hash));
    } else {
      window.location.hash = hash;
    }
  }

  function openProtectedView() {
    navigate(session && token ? 'dashboard' : 'auth');
  }

  function scrollToSection(id: string) {
    if (route.view !== 'home') {
      navigate('home');
      window.setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
      return;
    }
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function directoryLoad(filter: string) {
    const qs = filter ? `?country=${encodeURIComponent(filter)}` : '';
    try {
      const result = (await fetch(`/api/public/directory${qs}`).then((r) => r.json())) as {
        items: DirectoryItem[];
      };
      setDirectory(result.items ?? []);
    } catch {
      setDirectory([]);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    const res = await fetch('/api/auth/register-school', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ schoolName, fullName, email, password, country, city }),
    });
    const data = (await res.json()) as { token: string; session: SessionClaims; error?: string };
    if (!res.ok) {
      setAuthError(data.error ?? 'Registration failed');
      return;
    }
    sessionStorage.setItem('soa_token', data.token);
    sessionStorage.setItem('soa_session', JSON.stringify(data.session));
    setToken(data.token);
    setSession(data.session);
    navigate('dashboard');
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = (await res.json()) as { token: string; session: SessionClaims; error?: string };
    if (!res.ok) {
      setAuthError(data.error ?? 'Login failed');
      return;
    }
    sessionStorage.setItem('soa_token', data.token);
    sessionStorage.setItem('soa_session', JSON.stringify(data.session));
    setToken(data.token);
    setSession(data.session);
    navigate('dashboard');
  }

  function logout() {
    sessionStorage.removeItem('soa_token');
    sessionStorage.removeItem('soa_session');
    setToken(null);
    setSession(null);
    navigate('home');
  }

  async function trackApplication(e: React.FormEvent) {
    e.preventDefault();
    setTrackError('');
    const res = await fetch(`/api/admissions/track/${encodeURIComponent(trackingCode.trim())}`);
    const data = (await res.json()) as { application?: Record<string, unknown>; error?: string };
    if (!res.ok) {
      setTrackResult(null);
      setTrackError(data.error ?? 'Application not found');
      return;
    }
    setTrackResult(data.application ?? null);
  }

  const isLoggedIn = Boolean(session && token);
  const navActive =
    route.view === 'auth' ? undefined : (route.view as 'home' | 'directory' | 'admissions' | 'cbt');
  const showChrome = route.view !== 'site' && !(route.view === 'dashboard' && isLoggedIn);

  if (route.view === 'site' && route.slug) {
    return (
      <PublicSchoolSite
        slug={route.slug}
        onOpenPortal={openProtectedView}
        onTrackApplication={() => navigate('admissions')}
        onBackToPlatform={() => navigate(isLoggedIn ? 'dashboard' : 'home')}
      />
    );
  }

  if (route.view === 'dashboard' && isLoggedIn && session && token) {
    return (
      <div className="en-app-shell">
        <div className="en-page-content">
          <div className="en-container">
            <UnifiedDashboard session={session} token={token} onLogout={logout} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="en-app-shell">
      {showChrome && (
        <EduNav
          onHome={() => navigate('home')}
          onDirectory={() => navigate('directory')}
          onCbt={() => navigate('cbt')}
          onAdmissions={() => navigate('admissions')}
          onPortal={openProtectedView}
          isLoggedIn={isLoggedIn}
          onDashboard={() => navigate('dashboard')}
          active={navActive}
        />
      )}

      {route.view === 'home' && (
        <>
          <EduHero
            onStartTrial={() => navigate(isLoggedIn ? 'dashboard' : 'auth')}
            onWatchDemo={() => navigate('cbt')}
          />
          <EduFeatureBar />
          <EduHowItWorks onStartTrial={() => navigate(isLoggedIn ? 'dashboard' : 'auth')} />
          <EduAioSection onExploreFeatures={() => scrollToSection('principles')} />
          <EduPrinciplesSection />
          <EduStagesSection onSeeHowItWorks={() => scrollToSection('how-it-works')} />
          <EduStatsBar onStartTrial={() => navigate(isLoggedIn ? 'dashboard' : 'auth')} />
          <EduCtaBand
            onStartTrial={() => navigate(isLoggedIn ? 'dashboard' : 'auth')}
            onOpenDirectory={() => navigate('directory')}
          />
        </>
      )}

      {route.view === 'directory' && (
        <main className="en-page-content">
          <div className="en-container en-page__container">
            <header className="en-page__head">
              <span className="en-gold-label">School Discovery Directory</span>
              <h1 className="en-page__title">Find a school</h1>
              <p className="en-page__sub">
                Only schools that have published their website and opted in appear here. Student
                and financial records are never exposed.
              </p>
            </header>

            <form
              className="en-search-bar"
              onSubmit={(e) => {
                e.preventDefault();
                void directoryLoad(countryFilter);
              }}
            >
              <input
                className="en-input"
                type="search"
                placeholder="Filter by country…"
                value={countryFilter}
                onChange={(e) => setCountryFilter(e.target.value)}
                aria-label="Filter schools by country"
              />
              <button type="submit" className="btn-gold">
                Search
              </button>
            </form>

            {directory.length === 0 ? (
              <div className="en-empty">
                <strong>No published schools match this search.</strong>
                <span>Schools must publish their website and opt in to be listed.</span>
              </div>
            ) : (
              <div className="en-school-grid">
                {directory.map((item) => (
                  <article key={item.institutionId} className="en-school-card">
                    <div className="en-school-card__top">
                      <div className="en-school-card__monogram" aria-hidden="true">
                        {item.name.slice(0, 1).toUpperCase()}
                      </div>
                      <span className="en-badge">{item.institutionType.replace(/_/g, ' ')}</span>
                    </div>
                    <h2>{item.name}</h2>
                    <p className="en-school-card__location">
                      {[item.city, item.state, item.country].filter(Boolean).join(', ')}
                    </p>
                    {item.tagline && <p className="en-school-card__tagline">{item.tagline}</p>}
                    {item.educationLevels && item.educationLevels.length > 0 && (
                      <div className="en-school-card__levels">
                        {item.educationLevels.slice(0, 3).map((level) => (
                          <span key={level}>{level}</span>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      className="btn-outline-gold"
                      onClick={() => navigate('site', item.slug)}
                    >
                      Visit website →
                    </button>
                  </article>
                ))}
              </div>
            )}
          </div>
        </main>
      )}

      {route.view === 'cbt' && (
        <main className="en-page-content">
          <div className="en-container en-page__container">
            <OfflineCbtRunner
              token={token}
              studentId={session?.studentId ?? session?.sub ?? 'demo-student'}
              role={session?.role}
            />
          </div>
        </main>
      )}

      {route.view === 'admissions' && (
        <main className="en-page-content">
          <div className="en-container en-page__container">
            <header className="en-page__head">
              <span className="en-gold-label">Online Admissions</span>
              <h1 className="en-page__title">Track an application</h1>
              <p className="en-page__sub">
                Enter the tracking code you received when you applied. Applications are submitted
                through a school&apos;s public website.
              </p>
            </header>

            <div className="en-panel" style={{ maxWidth: '720px' }}>
              <form className="en-search-bar" onSubmit={(e) => void trackApplication(e)}>
                <input
                  className="en-input"
                  value={trackingCode}
                  onChange={(e) => setTrackingCode(e.target.value)}
                  placeholder="APP-XXXXXXXX"
                  aria-label="Application tracking code"
                  required
                />
                <button type="submit" className="btn-gold">
                  Track application
                </button>
              </form>

              {trackError && <div className="en-alert en-alert--error">{trackError}</div>}
              {trackResult && (
                <dl className="en-result-list">
                  {Object.entries(trackResult).map(([key, value]) => (
                    <div key={key}>
                      <dt>{key.replace(/_/g, ' ')}</dt>
                      <dd>{String(value)}</dd>
                    </div>
                  ))}
                </dl>
              )}

              <p className="en-muted" style={{ marginBottom: 0 }}>
                Looking for a school to apply to?{' '}
                <button type="button" className="en-link-btn" onClick={() => navigate('directory')}>
                  Browse the directory →
                </button>
              </p>
            </div>
          </div>
        </main>
      )}

      {(route.view === 'auth' || (route.view === 'dashboard' && !isLoggedIn)) && (
        <main className="en-auth">
          <div className="en-auth__aside">
            <span className="en-hero__label">ScholaOS for Schools</span>
            <h1>
              One platform.
              <br />
              <em>Every school day.</em>
            </h1>
            <p>
              Publish a professional website, manage academics and fees, admit students online, and
              run signed offline CBT — without stitching together six tools.
            </p>
            <ul className="en-auth__points">
              <li>Starter plan free for up to 150 students</li>
              <li>Parent and student portals with strict isolation</li>
              <li>Offline exam recovery and idempotent sync</li>
            </ul>
            <button className="en-link-btn en-link-btn--light" onClick={() => navigate('home')}>
              ← Back to platform overview
            </button>
          </div>

          <div className="en-auth__main">
            <div className="en-auth__card">
              <div className="en-tab-bar" role="tablist" aria-label="Authentication mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'register'}
                  className={`en-tab-btn${authMode === 'register' ? ' active' : ''}`}
                  onClick={() => {
                    setAuthMode('register');
                    setAuthError('');
                  }}
                >
                  Register school
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'login'}
                  className={`en-tab-btn${authMode === 'login' ? ' active' : ''}`}
                  onClick={() => {
                    setAuthMode('login');
                    setAuthError('');
                  }}
                >
                  Sign in
                </button>
              </div>

              {authError && <div className="en-alert en-alert--error">{authError}</div>}

              {authMode === 'register' ? (
                <form onSubmit={(e) => void handleRegister(e)} className="en-form-grid">
                  <div>
                    <h2 className="en-auth__title">Create your school workspace</h2>
                    <p className="en-muted" style={{ marginTop: '0.35rem' }}>
                      Free starter plan. No card required.
                    </p>
                  </div>
                  <label className="en-field">
                    <span className="en-label">School name</span>
                    <input
                      className="en-input"
                      value={schoolName}
                      onChange={(e) => setSchoolName(e.target.value)}
                      autoComplete="organization"
                      required
                    />
                  </label>
                  <label className="en-field">
                    <span className="en-label">Your full name</span>
                    <input
                      className="en-input"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      autoComplete="name"
                      required
                    />
                  </label>
                  <div className="en-field-row">
                    <label className="en-field">
                      <span className="en-label">Country</span>
                      <input
                        className="en-input"
                        value={country}
                        onChange={(e) => setCountry(e.target.value)}
                        autoComplete="country-name"
                      />
                    </label>
                    <label className="en-field">
                      <span className="en-label">City</span>
                      <input
                        className="en-input"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        autoComplete="address-level2"
                      />
                    </label>
                  </div>
                  <label className="en-field">
                    <span className="en-label">Work email</span>
                    <input
                      className="en-input"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      required
                    />
                  </label>
                  <label className="en-field">
                    <span className="en-label">Password</span>
                    <input
                      className="en-input"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      minLength={8}
                      autoComplete="new-password"
                      required
                    />
                    <span className="en-help">At least 8 characters.</span>
                  </label>
                  <button type="submit" className="btn-gold" style={{ justifyContent: 'center' }}>
                    Create school workspace
                  </button>
                </form>
              ) : (
                <form onSubmit={(e) => void handleLogin(e)} className="en-form-grid">
                  <div>
                    <h2 className="en-auth__title">Welcome back</h2>
                    <p className="en-muted" style={{ marginTop: '0.35rem' }}>
                      Sign in to your school workspace.
                    </p>
                  </div>
                  <label className="en-field">
                    <span className="en-label">Email</span>
                    <input
                      className="en-input"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      required
                    />
                  </label>
                  <label className="en-field">
                    <span className="en-label">Password</span>
                    <input
                      className="en-input"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                      required
                    />
                  </label>
                  <button type="submit" className="btn-gold" style={{ justifyContent: 'center' }}>
                    Sign in
                  </button>
                </form>
              )}
            </div>
          </div>
        </main>
      )}

      {showChrome && (
        <EduFooter
          onHome={() => navigate('home')}
          onDirectory={() => navigate('directory')}
          onCbt={() => navigate('cbt')}
          onAdmissions={() => navigate('admissions')}
          onPortal={openProtectedView}
        />
      )}
    </div>
  );
}
