import { useCallback, useEffect, useState } from 'react';

interface AdmissionsManagerProps {
  token: string;
}

type ApplicationStatus = 'submitted' | 'under_review' | 'accepted' | 'rejected' | 'enrolled';

interface ApplicationRow {
  id: string;
  tracking_code: string;
  applicant_name: string;
  guardian_email: string;
  target_class: string;
  status: ApplicationStatus;
  created_at: string;
}

interface CycleRow {
  id: string;
  title: string;
  is_open: number;
  application_count: number;
  created_at: string;
}

const STATUS_FILTERS: Array<{ value: '' | ApplicationStatus; label: string }> = [
  { value: '', label: 'All applications' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'under_review', label: 'Under review' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'enrolled', label: 'Enrolled' },
];

const STATUS_ACTIONS: Partial<Record<ApplicationStatus, ApplicationStatus[]>> = {
  submitted: ['under_review', 'accepted', 'rejected'],
  under_review: ['accepted', 'rejected'],
  accepted: ['rejected'],
  rejected: ['under_review'],
};

const STATUS_LABEL: Record<ApplicationStatus, string> = {
  submitted: 'Submitted',
  under_review: 'Under review',
  accepted: 'Accepted',
  rejected: 'Rejected',
  enrolled: 'Enrolled',
};

function statusClass(status: ApplicationStatus): string {
  if (status === 'accepted' || status === 'enrolled') return 'active';
  if (status === 'rejected') return 'inactive';
  return 'pending';
}

export function AdmissionsManager({ token }: AdmissionsManagerProps) {
  const [applications, setApplications] = useState<ApplicationRow[]>([]);
  const [cycles, setCycles] = useState<CycleRow[]>([]);
  const [filter, setFilter] = useState<'' | ApplicationStatus>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [note, setNote] = useState('');
  const [cycleTitle, setCycleTitle] = useState('');
  const [cycleBusy, setCycleBusy] = useState(false);

  const authHeaders = { Authorization: `Bearer ${token}` };

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const query = filter ? `?status=${encodeURIComponent(filter)}` : '';
    try {
      const [applicationsRes, cyclesRes] = await Promise.all([
        fetch(`/api/admissions/manage/applications${query}`, { headers: authHeaders }),
        fetch('/api/admissions/manage/cycles', { headers: authHeaders }),
      ]);
      if (!applicationsRes.ok) throw new Error('Unable to load applications');
      const applicationsData = (await applicationsRes.json()) as {
        applications: ApplicationRow[];
      };
      setApplications(applicationsData.applications ?? []);
      if (cyclesRes.ok) {
        const cyclesData = (await cyclesRes.json()) as { cycles: CycleRow[] };
        setCycles(cyclesData.cycles ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load applications');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function createCycle(e: React.FormEvent) {
    e.preventDefault();
    if (!cycleTitle.trim()) return;
    setCycleBusy(true);
    setError('');
    const res = await fetch('/api/admissions/manage/cycles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({ title: cycleTitle.trim() }),
    });
    setCycleBusy(false);
    if (!res.ok) {
      setError('Could not create the admission cycle.');
      return;
    }
    setCycleTitle('');
    setNote('Admission cycle created and open for applications.');
    await load();
  }

  async function toggleCycle(cycle: CycleRow) {
    setCycleBusy(true);
    setError('');
    const res = await fetch(`/api/admissions/manage/cycles/${cycle.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({ isOpen: cycle.is_open !== 1 }),
    });
    setCycleBusy(false);
    if (!res.ok) {
      setError('Could not update the admission cycle.');
      return;
    }
    setNote(cycle.is_open === 1 ? 'Admission cycle closed.' : 'Admission cycle reopened.');
    await load();
  }

  async function updateStatus(id: string, status: ApplicationStatus) {
    setBusyId(id);
    setError('');
    const res = await fetch(`/api/admissions/manage/applications/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({ status }),
    });
    setBusyId('');
    if (!res.ok) {
      setError('Could not update this application.');
      return;
    }
    setNote(`Application marked as ${STATUS_LABEL[status].toLowerCase()}.`);
    await load();
  }

  async function enrol(id: string) {
    const input = window.prompt(
      'Admission number for the new student (leave blank to generate one):',
      '',
    );
    if (input === null) return;
    setBusyId(id);
    setError('');
    const res = await fetch(`/api/admissions/manage/applications/${id}/enrol`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify(input.trim() ? { admissionNo: input.trim() } : {}),
    });
    const data = (await res.json().catch(() => ({}))) as { admissionNo?: string; error?: string };
    setBusyId('');
    if (!res.ok) {
      setError(data.error ?? 'Could not enrol this applicant.');
      return;
    }
    setNote(`Applicant enrolled as ${data.admissionNo ?? 'a new student'}.`);
    await load();
  }

  return (
    <div className="en-panel">
      <div className="en-panel__head">
        <div>
          <h3 className="en-panel__title" style={{ marginBottom: '0.25rem' }}>
            Online Admissions
          </h3>
          <p className="en-muted" style={{ margin: 0 }}>
            Review public applications, record decisions, and enrol accepted applicants.
          </p>
        </div>
        <select
          className="en-input"
          style={{ maxWidth: '220px' }}
          value={filter}
          onChange={(e) => setFilter(e.target.value as '' | ApplicationStatus)}
          aria-label="Filter applications by status"
        >
          {STATUS_FILTERS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {note && <div className="en-alert">{note}</div>}
      {error && <div className="en-alert en-alert--error">{error}</div>}

      <details className="en-cycles">
        <summary>
          <span>
            Admission cycles
            {cycles.length > 0 && (
              <span className="en-cycles__count">
                {cycles.filter((cycle) => cycle.is_open === 1).length} open / {cycles.length} total
              </span>
            )}
          </span>
          <span className="en-cycles__hint">
            {cycles.some((cycle) => cycle.is_open === 1)
              ? 'Apply Now is live on your public website'
              : 'No open cycle — public applications are paused'}
          </span>
        </summary>
        <div className="en-cycles__body">
          <p className="en-muted">
            A cycle is the application window shown on your public website. Keep one open while
            you are accepting students.
          </p>
          {cycles.length > 0 && (
            <ul className="en-cycles__list">
              {cycles.map((cycle) => (
                <li key={cycle.id}>
                  <div>
                    <strong>{cycle.title}</strong>
                    <span>
                      {cycle.application_count} application
                      {cycle.application_count === 1 ? '' : 's'} · created{' '}
                      {new Date(cycle.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="en-cycles__actions">
                    <span className={`en-status-pill ${cycle.is_open === 1 ? 'active' : 'inactive'}`}>
                      {cycle.is_open === 1 ? 'Open' : 'Closed'}
                    </span>
                    <button
                      type="button"
                      className="en-link-btn"
                      disabled={cycleBusy}
                      onClick={() => void toggleCycle(cycle)}
                    >
                      {cycle.is_open === 1 ? 'Close' : 'Reopen'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <form className="en-cycles__form" onSubmit={(e) => void createCycle(e)}>
            <input
              className="en-input"
              value={cycleTitle}
              onChange={(e) => setCycleTitle(e.target.value)}
              placeholder="e.g. 2027/2028 Intake"
              aria-label="Admission cycle title"
            />
            <button type="submit" className="btn-outline-gold" disabled={cycleBusy || !cycleTitle.trim()}>
              New cycle
            </button>
          </form>
        </div>
      </details>

      {loading ? (
        <p className="en-muted">Loading applications…</p>
      ) : applications.length === 0 ? (
        <div className="en-empty">
          <strong>No applications in this view.</strong>
          <span>
            Public applicants apply through a school admission cycle and receive a tracking code.
          </span>
        </div>
      ) : (
        <div className="en-table-wrap">
          <table className="en-data-table">
            <thead>
              <tr>
                <th>Applicant</th>
                <th>Target class</th>
                <th>Tracking code</th>
                <th>Status</th>
                <th>Received</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {applications.map((application) => (
                <tr key={application.id}>
                  <td>
                    <strong>{application.applicant_name}</strong>
                    <span className="en-cell-sub">{application.guardian_email}</span>
                  </td>
                  <td>{application.target_class}</td>
                  <td>
                    <code>{application.tracking_code}</code>
                  </td>
                  <td>
                    <span className={`en-status-pill ${statusClass(application.status)}`}>
                      {STATUS_LABEL[application.status]}
                    </span>
                  </td>
                  <td>{new Date(application.created_at).toLocaleDateString()}</td>
                  <td>
                    <div className="en-row-actions">
                      {(STATUS_ACTIONS[application.status] ?? []).map((next) => (
                        <button
                          key={next}
                          type="button"
                          className="en-link-btn"
                          disabled={busyId === application.id}
                          onClick={() => void updateStatus(application.id, next)}
                        >
                          {next === 'under_review'
                            ? 'Review'
                            : next === 'accepted'
                              ? 'Accept'
                              : 'Reject'}
                        </button>
                      ))}
                      {application.status === 'accepted' && (
                        <button
                          type="button"
                          className="btn-gold-sm"
                          disabled={busyId === application.id}
                          onClick={() => void enrol(application.id)}
                        >
                          Enrol student
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
