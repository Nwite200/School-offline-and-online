import { useEffect, useState } from 'react';

interface SandhillHeroProps {
  brandName: string;
  headline: string;
  tagline: string;
  ctaLabel: string;
  onCtaClick: () => void;
  onOpenPortal: () => void;
  onOpenCbt: () => void;
  onOpenDirectory: () => void;
}

export function SandhillHero({
  brandName,
  headline,
  tagline,
  ctaLabel,
  onCtaClick,
  onOpenPortal,
  onOpenCbt,
  onOpenDirectory,
}: SandhillHeroProps) {
  const [focalIndex, setFocalIndex] = useState(6);

  useEffect(() => {
    const onScroll = () => {
      const progress = Math.min(1, window.scrollY / 500);
      document.documentElement.style.setProperty('--scroll-p', progress.toFixed(3));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <section className="sandhill-stage" aria-label="Featured School Showcase">
      <header className="sandhill-topbar">
        <a href="#top" className="brand-mark">
          <span className="brand-monogram" aria-hidden="true">
            S
          </span>
          <span>{brandName}</span>
        </a>
        <nav className="topbar-actions" aria-label="Primary Navigation">
          <button type="button" className="nav-link-btn" onClick={onOpenDirectory}>
            Directory
          </button>
          <button type="button" className="nav-link-btn" onClick={onOpenCbt}>
            Offline CBT
          </button>
          <button type="button" className="nav-link-btn" onClick={onOpenPortal}>
            School Portal
          </button>
        </nav>
      </header>

      <div className="sandhill-hero-grid">
        <div>
          <h1 className="hero-headline">{headline}</h1>
          <p className="hero-copy">{tagline}</p>
        </div>

        <div className="node-field-wrap" aria-hidden="true">
          <div className="node-field">
            {Array.from({ length: 16 }).map((_, idx) => (
              <button
                key={idx}
                type="button"
                tabIndex={-1}
                onMouseEnter={() => setFocalIndex(idx)}
                onClick={() => setFocalIndex(idx)}
                className={`node-peg ${idx === focalIndex ? 'is-focal' : ''}`}
                style={{ border: 0, cursor: 'pointer' }}
                aria-label={`Interactive node ${idx + 1}`}
              />
            ))}
          </div>
        </div>

        <div className="vertical-rail" aria-hidden="true">
          <span className="rail-dot active" />
          <span className="rail-dot" />
          <span className="rail-dot" />
        </div>
      </div>

      <footer className="sandhill-bottom-bar">
        <div className="bottom-label">Core Platform</div>
        <div className="bottom-columns">
          <div>
            <div className="bottom-col-title">Website Builder</div>
            <div className="bottom-col-desc">Public-only templates, SEO &amp; custom domains</div>
          </div>
          <div>
            <div className="bottom-col-title">Offline-First CBT</div>
            <div className="bottom-col-desc">Signed packages, IndexedDB &amp; idempotent sync</div>
          </div>
          <div>
            <div className="bottom-col-title">School OS</div>
            <div className="bottom-col-desc">Admissions, fees, attendance &amp; portals</div>
          </div>
        </div>
        <button type="button" className="flush-cta" onClick={onCtaClick}>
          {ctaLabel}
        </button>
      </footer>
    </section>
  );
}
