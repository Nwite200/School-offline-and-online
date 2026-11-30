import { useEffect, useState } from 'react';
import type { WebsiteSection } from '@school/shared';

interface WebsiteBuilderProps {
  token: string;
}

interface WebsiteConfigRow {
  slug: string;
  name: string;
  template_id: string;
  palette_json: string;
  logo_url: string;
  hero_json: string;
  sections_json: string;
  seo_json: string;
  is_published: number;
  directory_opt_in: number;
  published_at: string | null;
}

interface HeroState {
  headline: string;
  tagline: string;
  ctaLabel: string;
  ctaHref: string;
}

interface SeoState {
  title: string;
  description: string;
}

interface PaletteState {
  primary: string;
  accent: string;
  surface: string;
  ink: string;
}

const SECTION_TYPES: Array<{ value: WebsiteSection['type']; label: string }> = [
  { value: 'about', label: 'About' },
  { value: 'academics', label: 'Academics' },
  { value: 'admissions', label: 'Admissions' },
  { value: 'facilities', label: 'Facilities' },
  { value: 'news', label: 'News' },
  { value: 'contact', label: 'Contact' },
  { value: 'custom', label: 'Custom' },
];

function parseJson<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function WebsiteBuilder({ token }: WebsiteBuilderProps) {
  const [config, setConfig] = useState<WebsiteConfigRow | null>(null);
  const [loadError, setLoadError] = useState('');
  const [hero, setHero] = useState<HeroState>({
    headline: '',
    tagline: '',
    ctaLabel: 'Apply Now',
    ctaHref: '#admissions',
  });
  const [seo, setSeo] = useState<SeoState>({ title: '', description: '' });
  const [palette, setPalette] = useState<PaletteState>({
    primary: '#00C8F8',
    accent: '#FF2E4C',
    surface: '#F6FAFD',
    ink: '#0A111F',
  });
  const [logoUrl, setLogoUrl] = useState('');
  const [sections, setSections] = useState<WebsiteSection[]>([]);
  const [directoryOptIn, setDirectoryOptIn] = useState(false);
  const [isPublished, setIsPublished] = useState(false);
  const [newSectionType, setNewSectionType] = useState<WebsiteSection['type']>('custom');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const authHeaders = { Authorization: `Bearer ${token}` };

  useEffect(() => {
    let cancelled = false;
    fetch('/api/website/config', { headers: authHeaders })
      .then(async (res) => {
        if (!res.ok) throw new Error('Unable to load website configuration');
        return (await res.json()) as { config: WebsiteConfigRow };
      })
      .then(({ config: row }) => {
        if (cancelled) return;
        setConfig(row);
        setIsPublished(row.is_published === 1);
        setDirectoryOptIn(row.directory_opt_in === 1);
        setLogoUrl(row.logo_url ?? '');
        setHero(
          parseJson<HeroState>(row.hero_json, {
            headline: row.name,
            tagline: '',
            ctaLabel: 'Apply Now',
            ctaHref: '#admissions',
          }),
        );
        setSeo(
          parseJson<SeoState>(row.seo_json, {
            title: row.name,
            description: '',
          }),
        );
        setPalette(
          parseJson<PaletteState>(row.palette_json, {
            primary: '#00C8F8',
            accent: '#FF2E4C',
            surface: '#F6FAFD',
            ink: '#0A111F',
          }),
        );
        const parsedSections = parseJson<WebsiteSection[]>(row.sections_json, []);
        setSections(Array.isArray(parsedSections) ? parsedSections : []);
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : 'Load failed');
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  function updateSection(id: string, patch: Partial<WebsiteSection>) {
    setSections((current) => current.map((section) => (section.id === id ? { ...section, ...patch } : section)));
  }

  function addSection() {
    const type = newSectionType;
    const label = SECTION_TYPES.find((option) => option.value === type)?.label ?? 'Section';
    setSections((current) => [
      ...current,
      {
        id: `${type}-${Date.now().toString(36)}`,
        type,
        title: label,
        subtitle: '',
        body: '',
        visible: true,
      },
    ]);
  }

  function removeSection(id: string) {
    setSections((current) => current.filter((section) => section.id !== id));
  }

  async function persistDraft(): Promise<boolean> {
    const res = await fetch('/api/website/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({
        templateId: config?.template_id,
        palette,
        logoUrl,
        hero,
        sections,
        seo,
        directoryOptIn,
      }),
    });
    return res.ok;
  }

  async function saveDraft() {
    setBusy(true);
    setStatus('');
    const ok = await persistDraft();
    setBusy(false);
    setStatus(ok ? 'Draft saved. Publish when you are ready.' : 'Could not save the draft.');
  }

  async function setPublished(next: boolean) {
    setBusy(true);
    setStatus('');
    if (next) {
      const saved = await persistDraft();
      if (!saved) {
        setBusy(false);
        setStatus('Could not save your latest edits, so nothing was published.');
        return;
      }
    }
    const res = await fetch(`/api/website/${next ? 'publish' : 'unpublish'}`, {
      method: 'POST',
      headers: authHeaders,
    });
    setBusy(false);
    if (res.ok) {
      setIsPublished(next);
      setStatus(
        next
          ? directoryOptIn
            ? 'Website published and listed in the School Discovery Directory.'
            : 'Website published. Opt in to the directory to appear in public search.'
          : 'Website unpublished. The public page is no longer available.',
      );
    } else {
      setStatus('Could not update the publish state.');
    }
  }

  function preview() {
    if (!config) return;
    window.open(
      `${window.location.origin}${window.location.pathname}#/school/${encodeURIComponent(config.slug)}`,
      '_blank',
      'noopener',
    );
  }

  if (loadError) {
    return (
      <div className="en-panel">
        <h2 className="en-panel__title">Website Builder</h2>
        <div className="en-alert en-alert--error">{loadError}</div>
      </div>
    );
  }

  if (!config) {
    return (
      <div className="en-panel" aria-busy="true">
        <h2 className="en-panel__title">Website Builder</h2>
        <p className="en-muted">Loading your website configuration…</p>
      </div>
    );
  }

  return (
    <div className="en-panel en-builder">
      <div className="en-builder__head">
        <div>
          <span className="en-gold-label">Public Website</span>
          <h2 className="en-panel__title" style={{ marginBottom: '0.35rem' }}>
            Website Builder
          </h2>
          <p className="en-muted" style={{ margin: 0 }}>
            Only the content on this page is ever public. Student, staff, exam, and financial
            records stay private.
          </p>
        </div>
        <div className="en-builder__state">
          <span className={`en-status-pill ${isPublished ? 'active' : 'inactive'}`}>
            {isPublished ? 'Published' : 'Draft'}
          </span>
          {isPublished && (
            <button type="button" className="en-link-btn" onClick={preview}>
              View public site ↗
            </button>
          )}
        </div>
      </div>

      {status && <div className="en-alert">{status}</div>}

      <div className="en-builder__layout">
        <div className="en-builder__form">
          <fieldset className="en-fieldset">
            <legend>Hero</legend>
            <div className="en-form-grid">
              <label className="en-field">
                <span className="en-label">Headline</span>
                <input
                  className="en-input"
                  value={hero.headline}
                  onChange={(e) => setHero({ ...hero, headline: e.target.value })}
                  placeholder="Welcome to our school"
                />
              </label>
              <label className="en-field">
                <span className="en-label">Tagline</span>
                <textarea
                  className="en-input"
                  rows={3}
                  value={hero.tagline}
                  onChange={(e) => setHero({ ...hero, tagline: e.target.value })}
                  placeholder="A short sentence about your school."
                />
              </label>
              <div className="en-field-row">
                <label className="en-field">
                  <span className="en-label">CTA label</span>
                  <input
                    className="en-input"
                    value={hero.ctaLabel}
                    onChange={(e) => setHero({ ...hero, ctaLabel: e.target.value })}
                  />
                </label>
                <label className="en-field">
                  <span className="en-label">CTA link</span>
                  <input
                    className="en-input"
                    value={hero.ctaHref}
                    onChange={(e) => setHero({ ...hero, ctaHref: e.target.value })}
                    placeholder="#admissions"
                  />
                </label>
              </div>
            </div>
          </fieldset>

          <fieldset className="en-fieldset">
            <legend>Search &amp; social</legend>
            <div className="en-form-grid">
              <label className="en-field">
                <span className="en-label">Page title</span>
                <input
                  className="en-input"
                  value={seo.title}
                  onChange={(e) => setSeo({ ...seo, title: e.target.value })}
                />
              </label>
              <label className="en-field">
                <span className="en-label">Meta description</span>
                <textarea
                  className="en-input"
                  rows={3}
                  maxLength={180}
                  value={seo.description}
                  onChange={(e) => setSeo({ ...seo, description: e.target.value })}
                />
                <span className="en-help">{seo.description.length}/180 characters</span>
              </label>
            </div>
          </fieldset>

          <fieldset className="en-fieldset">
            <legend>Brand</legend>
            <div className="en-form-grid">
              <label className="en-field">
                <span className="en-label">Logo URL</span>
                <input
                  className="en-input"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="https://…/logo.png"
                />
                <span className="en-help">Leave blank to use your school monogram.</span>
              </label>
              <div className="en-field-row">
                <label className="en-field">
                  <span className="en-label">Primary colour</span>
                  <span className="en-color-row">
                    <input
                      type="color"
                      value={palette.primary}
                      onChange={(e) => setPalette({ ...palette, primary: e.target.value })}
                      aria-label="Primary colour"
                    />
                    <input
                      className="en-input"
                      value={palette.primary}
                      onChange={(e) => setPalette({ ...palette, primary: e.target.value })}
                    />
                  </span>
                </label>
                <label className="en-field">
                  <span className="en-label">Accent colour</span>
                  <span className="en-color-row">
                    <input
                      type="color"
                      value={palette.accent}
                      onChange={(e) => setPalette({ ...palette, accent: e.target.value })}
                      aria-label="Accent colour"
                    />
                    <input
                      className="en-input"
                      value={palette.accent}
                      onChange={(e) => setPalette({ ...palette, accent: e.target.value })}
                    />
                  </span>
                </label>
              </div>
            </div>
          </fieldset>

          <fieldset className="en-fieldset">
            <legend>Page sections</legend>
            <div className="en-builder__sections">
              {sections.map((section) => (
                <details key={section.id} className="en-builder__section">
                  <summary>
                    <span className="en-builder__section-title">
                      <span className={`en-dot${section.visible ? ' on' : ''}`} />
                      {section.title || section.type}
                    </span>
                    <span className="en-builder__section-type">{section.type}</span>
                  </summary>
                  <div className="en-form-grid" style={{ marginTop: '0.85rem' }}>
                    <div className="en-field-row">
                      <label className="en-field">
                        <span className="en-label">Section type</span>
                        <select
                          className="en-input"
                          value={section.type}
                          onChange={(e) =>
                            updateSection(section.id, {
                              type: e.target.value as WebsiteSection['type'],
                            })
                          }
                        >
                          {SECTION_TYPES.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="en-field">
                        <span className="en-label">Title</span>
                        <input
                          className="en-input"
                          value={section.title}
                          onChange={(e) => updateSection(section.id, { title: e.target.value })}
                        />
                      </label>
                    </div>
                    <label className="en-field">
                      <span className="en-label">Subtitle</span>
                      <input
                        className="en-input"
                        value={section.subtitle ?? ''}
                        onChange={(e) => updateSection(section.id, { subtitle: e.target.value })}
                      />
                    </label>
                    <label className="en-field">
                      <span className="en-label">Body</span>
                      <textarea
                        className="en-input"
                        rows={4}
                        value={section.body}
                        onChange={(e) => updateSection(section.id, { body: e.target.value })}
                        placeholder="Separate paragraphs with a blank line."
                      />
                    </label>
                    <div className="en-builder__section-actions">
                      <label className="en-check">
                        <input
                          type="checkbox"
                          checked={section.visible}
                          onChange={(e) => updateSection(section.id, { visible: e.target.checked })}
                        />
                        <span>Visible on public site</span>
                      </label>
                      <button
                        type="button"
                        className="en-link-btn en-link-btn--danger"
                        onClick={() => removeSection(section.id)}
                      >
                        Remove section
                      </button>
                    </div>
                  </div>
                </details>
              ))}
              {sections.length === 0 && (
                <p className="en-muted">No sections yet. Add one below.</p>
              )}
            </div>
            <div className="en-builder__add">
              <select
                className="en-input"
                value={newSectionType}
                onChange={(e) => setNewSectionType(e.target.value as WebsiteSection['type'])}
                aria-label="New section type"
              >
                {SECTION_TYPES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <button type="button" className="btn-outline-gold" onClick={addSection}>
                Add section
              </button>
            </div>
          </fieldset>

          <fieldset className="en-fieldset">
            <legend>Discovery</legend>
            <label className="en-check">
              <input
                type="checkbox"
                checked={directoryOptIn}
                onChange={(e) => setDirectoryOptIn(e.target.checked)}
              />
              <span>
                List my published school in the public School Discovery Directory
              </span>
            </label>
            <p className="en-help">
              Directory entries show only your school name, location, levels, logo, and tagline.
            </p>
          </fieldset>

          <div className="en-builder__actions">
            <button type="button" className="btn-gold" onClick={() => void saveDraft()} disabled={busy}>
              {busy ? 'Saving…' : 'Save draft'}
            </button>
            {isPublished ? (
              <>
                <button
                  type="button"
                  className="btn-outline-gold"
                  onClick={() => void setPublished(true)}
                  disabled={busy}
                >
                  Republish
                </button>
                <button
                  type="button"
                  className="en-link-btn en-link-btn--danger"
                  onClick={() => void setPublished(false)}
                  disabled={busy}
                >
                  Unpublish
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn-outline-gold"
                onClick={() => void setPublished(true)}
                disabled={busy}
              >
                Publish website
              </button>
            )}
          </div>
        </div>

        <aside className="en-builder__preview" aria-label="Website preview">
          <div className="en-builder__preview-bar">
            <span className="en-builder__preview-dot" style={{ background: palette.primary }} />
            <span className="en-builder__preview-dot" style={{ background: palette.accent }} />
            <span className="en-builder__preview-url">{config.slug}.school</span>
          </div>
          <div className="en-builder__preview-page">
            <div className="en-builder__preview-hero" style={{ background: palette.ink }}>
              <span className="en-builder__preview-eyebrow">{config.name}</span>
              <strong>{hero.headline || config.name}</strong>
              <span>{hero.tagline || 'Add a tagline to introduce your school.'}</span>
              <span className="en-builder__preview-cta" style={{ background: palette.primary }}>
                {hero.ctaLabel || 'Apply Now'}
              </span>
            </div>
            <div className="en-builder__preview-sections">
              {sections
                .filter((section) => section.visible)
                .slice(0, 4)
                .map((section) => (
                  <div key={section.id} className="en-builder__preview-section">
                    <strong style={{ color: palette.primary }}>{section.title || section.type}</strong>
                    <span>{section.body || 'No content yet.'}</span>
                  </div>
                ))}
              {sections.filter((section) => section.visible).length === 0 && (
                <p className="en-help">Add a visible section to preview it here.</p>
              )}
            </div>
          </div>
          <p className="en-help" style={{ marginTop: '0.75rem' }}>
            Preview reflects saved content after publishing. Public page opens at{' '}
            <code>#/school/{config.slug}</code>.
          </p>
        </aside>
      </div>
    </div>
  );
}
