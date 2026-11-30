import {
  Backpack,
  BarChart3,
  BookOpen,
  ClipboardList,
  Cloud,
  Compass,
  Dumbbell,
  Globe2,
  GraduationCap,
  Headphones,
  Layers,
  ShieldCheck,
  Smartphone,
  Users,
  WifiOff,
  ClipboardCheck,
  type LucideIcon,
} from 'lucide-react';

const FEATURES: Array<{ icon: LucideIcon; title: string }> = [
  { icon: ClipboardCheck, title: 'Create & Manage Examinations' },
  { icon: Globe2, title: 'Build Your School Website' },
  { icon: Users, title: 'Manage Students & Staff' },
  { icon: BarChart3, title: 'Track Performance with Analytics' },
  { icon: WifiOff, title: 'Work Offline, Sync Later' },
  { icon: Smartphone, title: 'Access on Any Device' },
];

const DASH_NAV = [
  { label: 'Dashboard', active: true },
  { label: 'Examinations', active: false },
  { label: 'Students', active: false },
  { label: 'Results', active: false },
  { label: 'Attendance', active: false },
  { label: 'Fees', active: false },
  { label: 'Website', active: false },
  { label: 'Settings', active: false },
];

const CHECKLIST = [
  'Professional School Website',
  'Complete School Management',
  'Offline CBT Examinations',
  'Parent & Student Portals',
  'Online Admissions',
  'Automated Results & Reports',
  'Secure & Reliable',
];

const STAGES: Array<{ label: string; icon: LucideIcon; color: string }> = [
  { label: 'Primary Schools', icon: Backpack, color: '#1E6B45' },
  { label: 'Secondary Schools', icon: BookOpen, color: '#1A3A6B' },
  { label: 'Colleges & Universities', icon: GraduationCap, color: '#4A1A6B' },
  { label: 'Training Institutions', icon: Dumbbell, color: '#6B3A1A' },
  { label: 'Examination Centres', icon: ClipboardList, color: '#1A506B' },
];

const STATS: Array<{ icon: LucideIcon; num: string; label: string }> = [
  { icon: Layers, num: '6', label: 'Connected modules' },
  { icon: WifiOff, num: 'Offline', label: 'CBT without internet' },
  { icon: ShieldCheck, num: '7', label: 'Role-based access scopes' },
  { icon: Cloud, num: 'Edge', label: 'Cloudflare-first delivery' },
];

const CHART_BARS = [
  { h: '55%', month: 'Jan' },
  { h: '60%', month: 'Feb' },
  { h: '45%', month: 'Mar' },
  { h: '72%', month: 'Apr' },
  { h: '65%', month: 'May' },
  { h: '98%', month: 'Jun', hi: true },
];

const PRINCIPLES: Array<{ icon: LucideIcon; title: string; body: string }> = [
  {
    icon: WifiOff,
    title: 'Works when the internet does not',
    body: 'Exam packages are signed, cached, and recovered from IndexedDB. Submissions sync idempotently the moment a connection returns, with no duplicate grading.',
  },
  {
    icon: ShieldCheck,
    title: 'Isolated by design',
    body: 'Every record is scoped to one institution. Parent and student portal reads are checked against an explicit link or self-identity — never just a role.',
  },
  {
    icon: Compass,
    title: 'No mandatory AI bill',
    body: 'Onboarding uses a deterministic setup plan that a human administrator reviews and approves before any school data is changed.',
  },
];

interface EduLandingSectionsProps {
  onStartTrial: () => void;
  onExploreFeatures: () => void;
  onSeeHowItWorks: () => void;
  onOpenDirectory: () => void;
}

export function EduFeatureBar() {
  return (
    <section className="en-features-bar" aria-label="Platform capabilities">
      <div className="en-container">
        <div className="en-features-bar__grid">
          {FEATURES.map(({ icon: Icon, title }) => (
            <div key={title} className="en-feat-card">
              <div className="en-feat-card__icon" aria-hidden="true">
                <Icon size={24} strokeWidth={1.8} />
              </div>
              <div className="en-feat-card__title">{title}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function EduAioSection({ onExploreFeatures }: { onExploreFeatures: () => void }) {
  return (
    <section className="en-aio" id="platform" aria-label="All-in-one platform overview">
      <div className="en-container">
        <div className="en-aio__inner">
          {/* Left */}
          <div className="en-aio__left">
            <span className="en-gold-label">A Complete Solution</span>
            <h2 className="en-aio__title">
              Everything You Need
              <br />
              in One Platform
            </h2>
            <p className="en-aio__body">
              From a professional school website to advanced CBT, ScholaOS simplifies school
              operations and brings digital innovation to your institution.
            </p>
            <button className="btn-outline-gold" onClick={onExploreFeatures}>
              Explore All Features →
            </button>
          </div>

          {/* Centre: Dashboard Mockup */}
          <div className="en-dashboard-mock" role="img" aria-label="ScholaOS dashboard preview">
            <div className="en-dash-topbar">
              <div className="en-dash-topbar__dot" style={{ background: '#FF5F57' }} />
              <div className="en-dash-topbar__dot" style={{ background: '#FEBC2E' }} />
              <div className="en-dash-topbar__dot" style={{ background: '#28C840' }} />
              <span className="en-dash-topbar__title">📚 ScholaOS</span>
            </div>
            <div className="en-dash-body">
              {/* Sidebar */}
              <div className="en-dash-sidebar">
                <span className="en-dash-sidebar__logo">ScholaOS</span>
                {DASH_NAV.map((n) => (
                  <div key={n.label} className={`en-dash-nav-item${n.active ? ' active' : ''}`}>
                    <span style={{ fontSize: '0.6rem' }}>■</span> {n.label}
                  </div>
                ))}
              </div>
              {/* Main */}
              <div className="en-dash-main">
                <div className="en-dash-main__title">School Dashboard</div>
                <div className="en-dash-stats">
                  <div className="en-dash-stat">
                    <div className="en-dash-stat__num">2,540</div>
                    <div className="en-dash-stat__label">Total Students</div>
                  </div>
                  <div className="en-dash-stat">
                    <div className="en-dash-stat__num">24</div>
                    <div className="en-dash-stat__label">Exams This Term</div>
                  </div>
                  <div className="en-dash-stat">
                    <div className="en-dash-stat__num" style={{ color: '#059669' }}>
                      98%
                    </div>
                    <div className="en-dash-stat__label">Pass Rate</div>
                  </div>
                </div>
                <div className="en-dash-chart">
                  <div className="en-dash-chart__title">Academic Performance</div>
                  <div className="en-dash-chart__bar-wrap" aria-hidden="true">
                    {CHART_BARS.map((b) => (
                      <div
                        key={b.month}
                        className={`en-dash-chart__bar${b.hi ? ' highlight' : ''}`}
                        style={{ height: b.h }}
                        title={b.month}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Checklist */}
          <div className="en-aio__right">
            <div className="en-aio__checklist" role="list" aria-label="Platform features checklist">
              {CHECKLIST.map((item) => (
                <div key={item} className="en-aio__check-item" role="listitem">
                  <div className="en-aio__check-icon" aria-hidden="true">
                    <svg width="11" height="11" viewBox="0 0 11 11" fill="none">
                      <path
                        d="M2 5.5l2.5 2.5L9 3"
                        stroke="#0D1B2A"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                  <span>{item}</span>
                </div>
              ))}
            </div>
            <div className="en-aio__support-box">
              <div className="en-aio__support-icon" aria-hidden="true">
                <Headphones size={22} strokeWidth={1.9} />
              </div>
              <div>
                <div className="en-aio__support-title">Get Expert Support</div>
                <div className="en-aio__support-body">
                  Our dedicated team is here to help you at every step.
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function EduHowItWorks({ onStartTrial }: { onStartTrial: () => void }) {
  const steps = [
    {
      number: '01',
      title: 'Register your school',
      body: 'Create a free starter workspace in under a minute. No card, no mandatory AI add-on.',
    },
    {
      number: '02',
      title: 'Set up academics & your website',
      body: 'Use the guided onboarding plan, then edit your hero, sections, colours, and SEO in the website builder.',
    },
    {
      number: '03',
      title: 'Publish, admit, and run CBT',
      body: 'Go live in the discovery directory, take applications, enrol students, and deliver signed offline exams.',
    },
  ];

  return (
    <section className="en-how" id="how-it-works" aria-label="How ScholaOS works">
      <div className="en-container">
        <div className="en-how__head">
          <span className="en-gold-label">From Sign-Up to First Exam</span>
          <h2 className="en-how__title">Three steps. One connected school.</h2>
          <p className="en-how__sub">
            Start with what you have. Add modules as your team is ready.
          </p>
        </div>
        <ol className="en-how__steps">
          {steps.map((step, index) => (
            <li key={step.number} className="en-step">
              <div className="en-step__marker" aria-hidden="true">
                {step.number}
              </div>
              {index < steps.length - 1 && <div className="en-step__line" aria-hidden="true" />}
              <h3 className="en-step__title">{step.title}</h3>
              <p className="en-step__body">{step.body}</p>
            </li>
          ))}
        </ol>
        <div className="en-how__cta">
          <button className="btn-gold" onClick={onStartTrial}>
            Start Free Trial →
          </button>
          <span className="en-how__note">Starter plan includes 150 students · 500 MB storage</span>
        </div>
      </div>
    </section>
  );
}

export function EduPrinciplesSection() {
  return (
    <section className="en-principles" id="principles" aria-label="Engineering principles">
      <div className="en-container">
        <div className="en-principles__head">
          <span className="en-gold-label">Built for real school constraints</span>
          <h2 className="en-principles__title">
            Reliable where it matters:
            <br />
            <em>exams, records, and trust.</em>
          </h2>
        </div>
        <div className="en-principles__grid">
          {PRINCIPLES.map(({ icon: Icon, title, body }) => (
            <article key={title} className="en-principle">
              <div className="en-principle__icon" aria-hidden="true">
                <Icon size={20} strokeWidth={1.9} />
              </div>
              <h3 className="en-principle__title">{title}</h3>
              <p className="en-principle__body">{body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function EduStagesSection({ onSeeHowItWorks }: { onSeeHowItWorks: () => void }) {
  return (
    <section className="en-stages" aria-label="Education stages">
      <div className="en-container">
        <div className="en-stages__inner">
          <div>
            <span className="en-gold-label">Built for Every Stage of Education</span>
            <h2 className="en-stages__title">
              A Platform for
              <br />
              <em>Primary to University</em>
            </h2>
            <p className="en-stages__sub">Flexible, scalable and ready for your institution.</p>
            <button className="btn-outline-gold" onClick={onSeeHowItWorks}>
              See How It Works →
            </button>
          </div>
          <div className="en-stages__cards" role="list" aria-label="Institution types">
            {STAGES.map(({ label, icon: Icon, color }) => (
              <div key={label} className="en-stage-card" role="listitem">
                <div
                  className="en-stage-card__bg"
                  style={{ background: `linear-gradient(160deg, ${color} 0%, #0D1B2A 100%)` }}
                >
                  <div className="en-stage-card__icon" aria-hidden="true">
                    <Icon size={30} strokeWidth={1.6} />
                  </div>
                  <div className="en-stage-card__label">{label}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export function EduStatsBar({ onStartTrial }: { onStartTrial: () => void }) {
  return (
    <section className="en-stats" aria-label="Platform statistics">
      <div className="en-container">
        <div className="en-stats__inner">
          <div className="en-stats__items" role="list">
            {STATS.map(({ icon: Icon, num, label }) => (
              <div key={label} className="en-stat-item" role="listitem">
                <div className="en-stat-item__icon" aria-hidden="true">
                  <Icon size={22} strokeWidth={1.9} />
                </div>
                <div>
                  <div className="en-stat-item__num">{num}</div>
                  <div className="en-stat-item__label">{label}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="en-stats__cta">
            <div className="en-stats__cta-text">
              <strong>Ready to Transform Your School?</strong>
              <span>Join forward-thinking institutions building on ScholaOS.</span>
            </div>
            <button className="btn-gold-sm" onClick={onStartTrial}>
              Start Free Trial →
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export function EduCtaBand({
  onStartTrial,
  onOpenDirectory,
}: {
  onStartTrial: () => void;
  onOpenDirectory: () => void;
}) {
  return (
    <section className="en-cta-band" aria-label="Get started">
      <div className="en-container">
        <div className="en-cta-band__inner">
          <div>
            <span className="en-gold-label">Your next term starts here</span>
            <h2 className="en-cta-band__title">
              Bring your school online —
              <br />
              <em>without giving up offline reliability.</em>
            </h2>
            <p className="en-cta-band__body">
              Start free, publish a professional website, and run your first signed CBT when
              you are ready.
            </p>
          </div>
          <div className="en-cta-band__actions">
            <button className="btn-gold" onClick={onStartTrial}>
              Register Your School →
            </button>
            <button className="btn-outline-white" onClick={onOpenDirectory}>
              Browse the Directory
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export function EduFooter({
  onHome,
  onDirectory,
  onCbt,
  onAdmissions,
  onPortal,
}: {
  onHome: () => void;
  onDirectory: () => void;
  onCbt: () => void;
  onAdmissions: () => void;
  onPortal: () => void;
}) {
  return (
    <footer className="en-footer">
      <div className="en-container">
        <div className="en-footer__grid">
          <div className="en-footer__brand">
            <button className="en-logo" onClick={onHome} style={{ background: 'none', border: 0 }}>
              <div className="en-logo__icon" aria-hidden="true">
                <GraduationCap size={20} strokeWidth={1.9} />
              </div>
              <div className="en-logo__text">
                <div className="en-logo__name" style={{ color: '#fff' }}>
                  ScholaOS
                </div>
                <div className="en-logo__sub">Educate · Assess · Inspire</div>
              </div>
            </button>
            <p className="en-footer__tagline">
              The complete digital school platform: website, management, admissions, portals,
              and offline-first CBT.
            </p>
          </div>
          <div className="en-footer__col">
            <h4>Platform</h4>
            <button onClick={onCbt}>Offline CBT</button>
            <button onClick={onPortal}>School Portal</button>
            <button onClick={onDirectory}>School Directory</button>
          </div>
          <div className="en-footer__col">
            <h4>For Schools</h4>
            <button onClick={onAdmissions}>Track an Application</button>
            <button onClick={onPortal}>Register Your School</button>
            <button onClick={onHome}>Platform Overview</button>
          </div>
          <div className="en-footer__col">
            <h4>Trust</h4>
            <span>Institution-isolated data</span>
            <span>Signed exam packages</span>
            <span>Audited admin actions</span>
          </div>
        </div>
        <div className="en-footer__bottom">
          <span>© {new Date().getFullYear()} ScholaOS. Built on Cloudflare.</span>
          <span>No student or financial records are ever published to public websites.</span>
        </div>
      </div>
    </footer>
  );
}
