import { useState } from 'react';

interface OnboardingAssistantProps {
  token: string | null;
}

export function OnboardingAssistant({ token }: OnboardingAssistantProps) {
  const [schoolName, setSchoolName] = useState('');
  const [country, setCountry] = useState('');
  const [city, setCity] = useState('');
  const [levels, setLevels] = useState('Primary, Secondary');
  const [classes, setClasses] = useState('Grade 7, Grade 8, Grade 9');
  const [subjects, setSubjects] = useState('Mathematics, English, Physics');
  const [aboutContent, setAboutContent] = useState('');
  const [admissionsSummary, setAdmissionsSummary] = useState('');
  const [plan, setPlan] = useState<Array<{ step: number; title: string; completed: boolean }>>([]);
  const [message, setMessage] = useState('');

  async function generateSetupPlan(e: React.FormEvent) {
    e.preventDefault();
    const draft = {
      schoolName,
      country,
      city,
      educationLevels: levels.split(',').map((s) => s.trim()).filter(Boolean),
      sessionName: '2026/2027',
      termName: 'First Term',
      classes: classes.split(',').map((s) => s.trim()).filter(Boolean),
      subjects: subjects.split(',').map((s) => s.trim()).filter(Boolean),
      aboutContent,
      admissionsSummary,
      primaryColor: '#00C8F8',
    };

    if (!token) {
      setPlan([
        { step: 1, title: 'School Identity & Location', completed: Boolean(schoolName && country && city) },
        { step: 2, title: 'Levels, Sessions & Terms', completed: Boolean(levels) },
        { step: 3, title: 'Classes, Departments & Subjects', completed: Boolean(classes && subjects) },
        { step: 4, title: 'Logo & Visual Theme', completed: true },
        { step: 5, title: 'Admissions & Public Website Copy', completed: Boolean(aboutContent && admissionsSummary) },
        { step: 6, title: 'Administrator Review & Approval', completed: false },
      ]);
      setMessage('Deterministic setup plan generated locally. Sign in to save and approve.');
      return;
    }

    const res = await fetch('/api/onboarding/draft', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ currentStep: 5, draft }),
    });
    const data = await res.json();
    if (res.ok) {
      setPlan(data.setupPlan ?? []);
      setMessage('Draft saved. Review the setup plan and click Approve to populate your school profile.');
    }
  }

  async function approveOnboarding() {
    if (!token) return;
    const res = await fetch('/api/onboarding/approve', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setMessage('Human approval recorded! School profile, session, classes, and subjects populated.');
    }
  }

  return (
    <div className="card-flat" style={{ marginTop: '1.5rem' }}>
      <h3>Guided School Onboarding Assistant (Deterministic Fallback Ready)</h3>
      <p style={{ fontSize: '0.88rem', color: 'var(--ink-muted)' }}>
        Provider-independent setup wizard. Generates a structured plan and waits for explicit administrator approval before applying changes.
      </p>
      <form onSubmit={(e) => void generateSetupPlan(e)} className="grid-3" style={{ marginTop: '1rem' }}>
        <div>
          <label htmlFor="ob-name">School Name</label>
          <input id="ob-name" value={schoolName} onChange={(e) => setSchoolName(e.target.value)} required />
        </div>
        <div>
          <label htmlFor="ob-country">Country</label>
          <input id="ob-country" value={country} onChange={(e) => setCountry(e.target.value)} required />
        </div>
        <div>
          <label htmlFor="ob-city">City</label>
          <input id="ob-city" value={city} onChange={(e) => setCity(e.target.value)} required />
        </div>
        <div>
          <label htmlFor="ob-levels">Education Levels (comma-separated)</label>
          <input id="ob-levels" value={levels} onChange={(e) => setLevels(e.target.value)} />
        </div>
        <div>
          <label htmlFor="ob-classes">Classes</label>
          <input id="ob-classes" value={classes} onChange={(e) => setClasses(e.target.value)} />
        </div>
        <div>
          <label htmlFor="ob-subjects">Subjects</label>
          <input id="ob-subjects" value={subjects} onChange={(e) => setSubjects(e.target.value)} />
        </div>
        <div>
          <label htmlFor="ob-about">About Content</label>
          <textarea id="ob-about" rows={2} value={aboutContent} onChange={(e) => setAboutContent(e.target.value)} />
        </div>
        <div>
          <label htmlFor="ob-adm">Admissions Information</label>
          <textarea id="ob-adm" rows={2} value={admissionsSummary} onChange={(e) => setAdmissionsSummary(e.target.value)} />
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: '0.5rem' }}>
          <button type="submit" className="btn-primary">
            Generate Setup Plan
          </button>
          {token && plan.length > 0 && (
            <button type="button" className="btn-secondary" onClick={() => void approveOnboarding()}>
              Approve &amp; Apply
            </button>
          )}
        </div>
      </form>
      {message && <p style={{ marginTop: '0.75rem', fontWeight: 600 }}>{message}</p>}
      {plan.length > 0 && (
        <ul style={{ marginTop: '0.75rem', paddingLeft: '1.2rem' }}>
          {plan.map((item) => (
            <li key={item.step}>
              <strong>Step {item.step}: {item.title}</strong> — {item.completed ? 'Ready' : 'Incomplete / Needs Review'}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
