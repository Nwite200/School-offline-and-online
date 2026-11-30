import { useEffect, useState } from 'react';
import {
  BookOpen,
  Building2,
  ClipboardEdit,
  Globe2,
  Mail,
  MapPin,
  Newspaper,
  Phone,
  School,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import type { PublicSchoolProfile, WebsiteSection } from '@school/shared';

interface PublicSchoolSiteProps {
  slug: string;
  onOpenPortal: () => void;
  onTrackApplication: () => void;
  onBackToPlatform: () => void;
}

interface AdmissionCycle {
  id: string;
  title: string;
  schema: unknown;
}

interface ApplyFormState {
  applicantName: string;
  guardianEmail: string;
  targetClass: string;
  notes: string;
}

const SECTION_ICONS: Record<WebsiteSection['type'], LucideIcon> = {
  about: School,
  academics: BookOpen,
  admissions: ClipboardEdit,
  facilities: Building2,
  news: Newspaper,
  contact: Mail,
  custom: Sparkles,
};

function paragraphs(body: string): string[] {
  return body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export function PublicSchoolSite({
  slug,
  onOpenPortal,
  onTrackApplication,
  onBackToPlatform,
}: PublicSchoolSiteProps) {
  const [profile, setProfile] = useState<PublicSchoolProfile | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');
  const [cycle, setCycle] = useState<AdmissionCycle | null>(null);
  const [apply, setApply] = useState<ApplyFormState>({
    applicantName: '',
    guardianEmail: '',
    targetClass: '',
    notes: '',
  });
  const [applyBusy, setApplyBusy] = useState(false);
  const [applyError, setApplyError] = useState('');
  const [applyCode, setApplyCode] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setState('loading');
    setProfile(null);

    fetch(`/api/public/schools/${encodeURIComponent(slug)}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error('not-found');
        return (await res.json()) as { school: PublicSchoolProfile };
      })
      .then((data) => {
        setProfile(data.school);
        setState('ready');
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setState('missing');
      });

    return () => controller.abort();
  }, [slug]);

  useEffect(() => {
    if (!profile) return;
    const previousTitle = document.title;
    document.title = profile.seo.title || `${profile.name} | Official School Website`;
    const meta = document.querySelector('meta[name="description"]');
    const previousDescription = meta?.getAttribute('content') ?? '';
    if (meta) {
      meta.setAttribute('content', profile.seo.description || profile.hero.tagline || profile.name);
    }
    return () => {
      document.title = previousTitle;
      if (meta) meta.setAttribute('content', previousDescription);
    };
  }, [profile]);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/admissions/cycles/${encodeURIComponent(slug)}`, { signal: controller.signal })
      .then(async (res) => (res.ok ? ((await res.json()) as { cycle: AdmissionCycle }).cycle : null))
      .then((next) => setCycle(next))
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setCycle(null);
      });
    return () => controller.abort();
  }, [slug]);

  async function submitApplication(event: React.FormEvent) {
    event.preventDefault();
    if (!cycle) return;
    setApplyBusy(true);
    setApplyError('');
    const res = await fetch(`/api/admissions/apply/${cycle.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        applicantName: apply.applicantName,
        guardianEmail: apply.guardianEmail,
        targetClass: apply.targetClass,
        payload: { notes: apply.notes },
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { trackingCode?: string; error?: string };
    setApplyBusy(false);
    if (!res.ok || !data.trackingCode) {
      setApplyError(data.error ?? 'Could not submit the application. Please try again.');
      return;
    }
    setApplyCode(data.trackingCode);
  }

  if (state === 'loading') {
    return (
      <div className="en-site en-site--state" aria-busy="true">
        <div className="en-site__loader">Loading school website…</div>
      </div>
    );
  }

  if (state === 'missing' || !profile) {
    return (
      <div className="en-site en-site--state">
        <div className="en-site__missing">
          <span className="en-site__missing-icon" aria-hidden="true">
            🏫
          </span>
          <h1>This school website is not published</h1>
          <p>
            The school may still be preparing its site, or the address is incorrect. Only
            explicitly published websites are visible publicly.
          </p>
          <div className="en-site__missing-actions">
            <button className="btn-gold" onClick={onBackToPlatform}>
              Back to ScholaOS
            </button>
          </div>
        </div>
      </div>
    );
  }

  const palette = profile.palette;
  const style = {
    '--site-primary': palette.primary,
    '--site-accent': palette.accent,
    '--site-surface': palette.surface,
    '--site-ink': palette.ink,
    '--site-display': `${profile.typography.display}, 'Plus Jakarta Sans', system-ui, sans-serif`,
    '--site-body': `${profile.typography.body}, Inter, system-ui, sans-serif`,
  } as React.CSSProperties;

  const visibleSections = profile.sections.filter((section) => section.visible);
  const navSections = visibleSections.filter((section) => section.type !== 'custom').slice(0, 5);
  const location = [profile.city, profile.state, profile.country].filter(Boolean).join(', ');

  function jumpToAnchor(event: React.MouseEvent<HTMLAnchorElement>, target: string) {
    if (!target.startsWith('#')) return;
    const element = document.getElementById(target.slice(1));
    if (!element) return;
    event.preventDefault();
    element.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <div className="en-site" style={style}>
      <header className="en-site__header">
        <div className="en-site__header-inner">
          <a
            className="en-site__brand"
            href="#site-top"
            onClick={(e) => jumpToAnchor(e, '#site-top')}
          >
            {profile.logoUrl ? (
              <img className="en-site__logo" src={profile.logoUrl} alt={`${profile.name} logo`} />
            ) : (
              <span className="en-site__monogram" aria-hidden="true">
                {profile.name.slice(0, 1).toUpperCase()}
              </span>
            )}
            <span>
              <strong>{profile.name}</strong>
              <small>{profile.institutionType.replace(/_/g, ' ')}</small>
            </span>
          </a>

          <nav className="en-site__nav" aria-label="School website sections">
            {navSections.map((section) => (
              <a
                key={section.id}
                href={`#section-${section.id}`}
                onClick={(e) => jumpToAnchor(e, `#section-${section.id}`)}
              >
                {section.title}
              </a>
            ))}
          </nav>

          <div className="en-site__header-actions">
            <button className="en-site__portal" onClick={onOpenPortal}>
              School Portal
            </button>
            <a
              className="en-site__apply"
              href="#admissions"
              onClick={(e) => jumpToAnchor(e, '#admissions')}
            >
              {profile.hero.ctaLabel || 'Apply Now'}
            </a>
          </div>
        </div>
      </header>

      <main id="site-top">
        <section className="en-site__hero">
          <div className="en-site__hero-inner">
            <div className="en-site__hero-copy">
              <span className="en-site__eyebrow">
                {profile.educationLevels.length > 0
                  ? profile.educationLevels.join(' · ')
                  : 'Official School Website'}
              </span>
              <h1>{profile.hero.headline || profile.name}</h1>
              <p>{profile.hero.tagline}</p>
              <div className="en-site__hero-actions">
                <a
                  className="en-site__apply en-site__apply--large"
                  href={profile.hero.ctaHref || '#admissions'}
                  onClick={(e) => jumpToAnchor(e, profile.hero.ctaHref || '#admissions')}
                >
                  {profile.hero.ctaLabel || 'Apply Now'}
                </a>
                <a
                  className="en-site__ghost"
                  href="#section-contact"
                  onClick={(e) => jumpToAnchor(e, '#section-contact')}
                >
                  Contact the school
                </a>
              </div>
              {location && <div className="en-site__location">📍 {location}</div>}
            </div>

            <div className="en-site__hero-panel">
              <div className="en-site__stat">
                <strong>{profile.educationLevels.length || '—'}</strong>
                <span>education levels</span>
              </div>
              <div className="en-site__stat">
                <strong>{visibleSections.length}</strong>
                <span>published sections</span>
              </div>
              <div className="en-site__stat">
                <strong>{profile.publishedAt ? new Date(profile.publishedAt).getFullYear() : '—'}</strong>
                <span>website live since</span>
              </div>
              <div className="en-site__stat">
                <strong>{cycle ? 'Open' : 'Closed'}</strong>
                <span>online admissions</span>
              </div>
              <div className="en-site__hero-note">
                <span aria-hidden="true">🔒</span>
                <p>Student, staff, and financial records are never published here.</p>
              </div>
            </div>
          </div>
        </section>

        {visibleSections.map((section, index) => {
          const SectionIcon = SECTION_ICONS[section.type] ?? Sparkles;
          return (
            <section
              key={section.id}
              id={`section-${section.id}`}
              className={`en-site__section${index % 2 === 1 ? ' en-site__section--alt' : ''}`}
            >
              <div className="en-site__section-inner">
                <div className="en-site__section-head">
                  <span className="en-site__section-icon" aria-hidden="true">
                    <SectionIcon size={21} strokeWidth={1.8} />
                  </span>
                  <div>
                    {section.subtitle && <span className="en-site__eyebrow">{section.subtitle}</span>}
                    <h2>{section.title}</h2>
                  </div>
                </div>
                <div className="en-site__section-body">
                  {paragraphs(section.body).map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}
                  {section.items && section.items.length > 0 && (
                    <ul className="en-site__items">
                      {section.items.map((item) => (
                        <li key={item.label}>
                          <strong>{item.label}</strong>
                          <span>{item.description}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {section.type === 'contact' && (
                    <div className="en-site__contact">
                      {profile.contactEmail && (
                        <a href={`mailto:${profile.contactEmail}`}>
                          <Mail size={14} /> {profile.contactEmail}
                        </a>
                      )}
                      {profile.contactPhone && (
                        <a href={`tel:${profile.contactPhone}`}>
                          <Phone size={14} /> {profile.contactPhone}
                        </a>
                      )}
                      {profile.address && (
                        <span>
                          <MapPin size={14} /> {profile.address}
                        </span>
                      )}
                      {location && (
                        <span>
                          <Globe2 size={14} /> {location}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </section>
          );
        })}

        <section className="en-site__cta" id="admissions">
          <div className="en-site__cta-inner en-site__cta-inner--apply">
            <div>
              <span className="en-site__eyebrow">Admissions</span>
              <h2>Ready to join {profile.name}?</h2>
              <p>
                Submit an application online and track its progress with the code you receive.
              </p>
              <button className="en-site__ghost en-site__ghost--dark" onClick={onTrackApplication}>
                Already applied? Track it →
              </button>
            </div>

            {applyCode ? (
              <div className="en-site__apply-success" role="status">
                <span className="en-site__apply-success-icon" aria-hidden="true">
                  ✓
                </span>
                <strong>Application received</strong>
                <p>Keep this tracking code safe. You will need it to check your status.</p>
                <code>{applyCode}</code>
                <button className="en-site__apply" onClick={onTrackApplication}>
                  Track application
                </button>
              </div>
            ) : cycle ? (
              <form className="en-site__apply-form" onSubmit={(e) => void submitApplication(e)}>
                <div className="en-site__apply-form-head">
                  <strong>{cycle.title}</strong>
                  <span>Applications are open</span>
                </div>
                <label>
                  <span>Student full name</span>
                  <input
                    value={apply.applicantName}
                    onChange={(e) => setApply({ ...apply, applicantName: e.target.value })}
                    required
                  />
                </label>
                <label>
                  <span>Guardian email</span>
                  <input
                    type="email"
                    value={apply.guardianEmail}
                    onChange={(e) => setApply({ ...apply, guardianEmail: e.target.value })}
                    required
                  />
                </label>
                <div className="en-site__apply-form-row">
                  <label>
                    <span>Target class</span>
                    <input
                      value={apply.targetClass}
                      onChange={(e) => setApply({ ...apply, targetClass: e.target.value })}
                      placeholder="e.g. Grade 7"
                      required
                    />
                  </label>
                  <label>
                    <span>Notes (optional)</span>
                    <input
                      value={apply.notes}
                      onChange={(e) => setApply({ ...apply, notes: e.target.value })}
                    />
                  </label>
                </div>
                {applyError && <p className="en-site__apply-error">{applyError}</p>}
                <button type="submit" className="en-site__apply" disabled={applyBusy}>
                  {applyBusy ? 'Submitting…' : 'Submit application'}
                </button>
              </form>
            ) : (
              <div className="en-site__apply-closed">
                <strong>Online applications are not open right now.</strong>
                <p>
                  {profile.contactEmail ? (
                    <>
                      Contact the school at{' '}
                      <a href={`mailto:${profile.contactEmail}`}>{profile.contactEmail}</a> for
                      admission details.
                    </>
                  ) : (
                    'Contact the school office for admission details.'
                  )}
                </p>
                <button className="en-site__ghost en-site__ghost--dark" onClick={onTrackApplication}>
                  Track an existing application
                </button>
              </div>
            )}
          </div>
        </section>
      </main>

      <footer className="en-site__footer">
        <div className="en-site__footer-inner">
          <div>
            <strong>{profile.name}</strong>
            <span>{location}</span>
          </div>
          <div className="en-site__footer-meta">
            <span>
              Published {profile.publishedAt ? new Date(profile.publishedAt).toLocaleDateString() : 'recently'}
            </span>
            <button onClick={onBackToPlatform}>Powered by ScholaOS</button>
          </div>
        </div>
      </footer>
    </div>
  );
}
