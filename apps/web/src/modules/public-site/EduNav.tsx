import { useEffect, useState } from 'react';
import { GraduationCap } from 'lucide-react';

interface EduNavProps {
  onHome: () => void;
  onDirectory: () => void;
  onCbt: () => void;
  onAdmissions: () => void;
  onPortal: () => void;
  isLoggedIn: boolean;
  onDashboard: () => void;
  active?: 'home' | 'directory' | 'admissions' | 'cbt' | 'auth';
}

export function EduNav({
  onHome,
  onDirectory,
  onCbt,
  onAdmissions,
  isLoggedIn,
  onDashboard,
  onPortal,
  active,
}: EduNavProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [active]);

  const links = [
    { id: 'home' as const, label: 'Home', action: onHome },
    { id: 'directory' as const, label: 'Directory', action: onDirectory },
    { id: 'admissions' as const, label: 'Admissions', action: onAdmissions },
    { id: 'cbt' as const, label: 'Offline CBT', action: onCbt },
  ];

  function run(action: () => void) {
    setMenuOpen(false);
    action();
  }

  return (
    <nav className="en-nav" aria-label="Main navigation">
      <div className="en-container">
        <div className="en-nav__inner">
          {/* Logo */}
          <button className="en-logo" onClick={() => run(onHome)} aria-label="ScholaOS home">
            <div className="en-logo__icon" aria-hidden="true">
              <GraduationCap size={20} strokeWidth={1.9} />
            </div>
            <div className="en-logo__text">
              <div className="en-logo__name">ScholaOS</div>
              <div className="en-logo__sub">Educate · Assess · Inspire</div>
            </div>
          </button>

          {/* Nav Links */}
          <div className="en-nav__links">
            {links.map(({ id, label, action }) => (
              <button
                key={id}
                className={`en-nav__link${active === id ? ' active' : ''}`}
                onClick={() => run(action)}
                aria-current={active === id ? 'page' : undefined}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Actions */}
          <div className="en-nav__actions">
            {isLoggedIn ? (
              <button className="btn-gold" onClick={() => run(onDashboard)}>
                Dashboard →
              </button>
            ) : (
              <>
                <button className="en-nav__demo" onClick={() => run(onPortal)}>
                  Sign In
                </button>
                <button className="btn-gold" onClick={() => run(onPortal)}>
                  Start Free Trial →
                </button>
              </>
            )}
            <button
              type="button"
              className="en-nav__burger"
              aria-expanded={menuOpen}
              aria-controls="en-mobile-menu"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <span aria-hidden="true">{menuOpen ? '✕' : '☰'}</span>
            </button>
          </div>
        </div>

        {menuOpen && (
          <div className="en-mobile-menu" id="en-mobile-menu">
            {links.map(({ id, label, action }) => (
              <button key={id} onClick={() => run(action)}>
                {label}
              </button>
            ))}
            <button onClick={() => run(isLoggedIn ? onDashboard : onPortal)}>
              {isLoggedIn ? 'Dashboard' : 'Sign In / Register'}
            </button>
          </div>
        )}
      </div>
    </nav>
  );
}
