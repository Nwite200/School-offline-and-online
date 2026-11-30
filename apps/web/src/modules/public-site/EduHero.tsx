interface EduHeroProps {
  onStartTrial: () => void;
  onWatchDemo: () => void;
}

export function EduHero({ onStartTrial, onWatchDemo }: EduHeroProps) {
  const checks = ['School Website', 'School Management', 'Offline CBT', 'Parent Portal'];

  return (
    <section className="en-hero" aria-label="Hero — ScholaOS Digital School Platform">
      <div className="en-container" style={{ width: '100%' }}>
        <div className="en-hero__inner">
          {/* Left: Content */}
          <div>
            <span className="en-hero__label">The Complete Digital School Platform</span>
            <h1 className="en-hero__headline">
              Your School.
              <br />
              <em>Smarter. Stronger.</em>
            </h1>
            <p className="en-hero__subtitle">
              A powerful platform to manage your school, conduct offline CBT, and connect with
              parents across Africa and beyond.
            </p>

            {/* Checks */}
            <div className="en-hero__checks" role="list" aria-label="Core features">
              {checks.map((c) => (
                <div key={c} className="en-hero__check" role="listitem">
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <circle cx="8" cy="8" r="8" fill="currentColor" />
                    <path
                      d="M4.5 8l2.5 2.5L11.5 6"
                      stroke="#0D1B2A"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>{c}</span>
                </div>
              ))}
            </div>

            {/* CTAs */}
            <div className="en-hero__ctas">
              <button className="btn-gold" onClick={onStartTrial} aria-label="Start free trial">
                Start Free Trial →
              </button>
              <button
                className="btn-outline-white"
                onClick={onWatchDemo}
                aria-label="Watch platform demo"
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                  <circle cx="7" cy="7" r="6.5" stroke="currentColor" />
                  <path d="M5.5 4.5l5 2.5-5 2.5V4.5z" fill="currentColor" />
                </svg>
                See Offline CBT
              </button>
            </div>

            {/* Trust line */}
            <div className="en-hero__trust">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                <path
                  d="M7 1l1.5 3H12l-2.6 2.1 1 3.4L7 7.6l-3.4 1.9 1-3.4L2 4h3.5L7 1z"
                  fill="currentColor"
                />
              </svg>
              <span>Built for primary, secondary &amp; tertiary institutions</span>
            </div>
          </div>

          {/* Right: Product preview */}
          <div className="en-hero__img-wrap">
            <div className="en-hero__preview">
              <div className="en-hero__preview-top">
                <span className="en-hero__preview-dot" />
                <span className="en-hero__preview-app">ScholaOS · Exam integrity</span>
                <span className="en-hero__preview-live">Live</span>
              </div>
              <div className="en-hero__preview-body">
                <div className="en-hero__preview-question">
                  <span className="en-hero__preview-badge">CBT · Physics · Q4 of 20</span>
                  <p className="en-hero__preview-prompt">
                    Which property proves an offline exam package was not altered?
                  </p>
                  <div className="en-hero__preview-options">
                    {['Digital signature', 'DNS caching', 'URL encoding', 'CSS minification'].map(
                      (option, index) => (
                        <div
                          key={option}
                          className={`en-hero__preview-option${index === 0 ? ' selected' : ''}`}
                        >
                          <span className="en-hero__preview-letter">
                            {String.fromCharCode(65 + index)}
                          </span>
                          {option}
                        </div>
                      ),
                    )}
                  </div>
                </div>

                <div className="en-hero__preview-card en-hero__preview-card--verified">
                  <span className="en-hero__preview-icon" aria-hidden="true">
                    ✓
                  </span>
                  <div>
                    <strong>Signature verified</strong>
                    <span>ECDSA P-256 · local</span>
                  </div>
                </div>

                <div className="en-hero__preview-card en-hero__preview-card--queue">
                  <div>
                    <strong>Offline queue</strong>
                    <span>1 submission waiting</span>
                  </div>
                  <span className="en-hero__preview-pulse" aria-hidden="true" />
                </div>
              </div>
            </div>
            <p className="en-hero__caption">
              Examinations without boundaries.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
