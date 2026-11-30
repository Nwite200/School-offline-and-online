import { useCallback, useEffect, useMemo, useState } from 'react';

interface AttendanceManagerProps {
  token: string;
  canManage: boolean;
}

type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';

interface ClassRow {
  id: string;
  name: string;
}

interface StudentRow {
  id: string;
  full_name: string;
  admission_no: string;
  class_id: string | null;
}

const STATUS_OPTIONS: AttendanceStatus[] = ['present', 'absent', 'late', 'excused'];

function today() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  return new Date(now.getTime() - offset * 60_000).toISOString().slice(0, 10);
}

export function AttendanceManager({ token, canManage }: AttendanceManagerProps) {
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [classId, setClassId] = useState('');
  const [date, setDate] = useState(today);
  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const authHeaders = { Authorization: `Bearer ${token}` };

  useEffect(() => {
    Promise.all([
      fetch('/api/school/classes', { headers: authHeaders }),
      fetch('/api/school/students', { headers: authHeaders }),
    ])
      .then(async ([classesRes, studentsRes]) => {
        if (classesRes.ok) {
          const data = (await classesRes.json()) as { classes: ClassRow[] };
          setClasses(data.classes ?? []);
          if (data.classes?.[0]) setClassId((current) => current || data.classes[0].id);
        }
        if (studentsRes.ok) {
          const data = (await studentsRes.json()) as { students: StudentRow[] };
          setStudents(data.students ?? []);
        }
      })
      .catch(() => setError('Could not load classes or students.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const roster = useMemo(
    () => students.filter((student) => student.class_id === classId),
    [students, classId],
  );

  const loadExisting = useCallback(async () => {
    if (!classId || !date) return;
    setLoading(true);
    setError('');
    setNote('');
    try {
      const res = await fetch(
        `/api/school/attendance?classId=${encodeURIComponent(classId)}&date=${encodeURIComponent(date)}`,
        { headers: authHeaders },
      );
      if (!res.ok) throw new Error('Could not load attendance');
      const data = (await res.json()) as {
        records: Array<{ student_id: string; status: AttendanceStatus }>;
      };
      const existing = new Map(data.records.map((record) => [record.student_id, record.status]));
      const next: Record<string, AttendanceStatus> = {};
      for (const student of roster) {
        next[student.id] = existing.get(student.id) ?? 'present';
      }
      setStatuses(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load attendance');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId, date, roster]);

  useEffect(() => {
    void loadExisting();
  }, [loadExisting]);

  async function save() {
    if (!classId || roster.length === 0) return;
    setBusy(true);
    setError('');
    setNote('');
    const res = await fetch('/api/school/attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({
        classId,
        attendanceDate: date,
        records: roster.map((student) => ({
          studentId: student.id,
          status: statuses[student.id] ?? 'present',
        })),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { recorded?: number; error?: string };
    setBusy(false);
    if (!res.ok) {
      setError(data.error ?? 'Could not save attendance.');
      return;
    }
    setNote(`Attendance saved for ${data.recorded ?? roster.length} students.`);
  }

  function setAll(status: AttendanceStatus) {
    setStatuses(Object.fromEntries(roster.map((student) => [student.id, status])));
  }

  const summary = roster.reduce(
    (counts, student) => {
      const status = statuses[student.id] ?? 'present';
      counts[status] += 1;
      return counts;
    },
    { present: 0, absent: 0, late: 0, excused: 0 } as Record<AttendanceStatus, number>,
  );

  return (
    <div className="en-panel">
      <div className="en-panel__head">
        <div>
          <h3 className="en-panel__title" style={{ marginBottom: '0.25rem' }}>
            Attendance
          </h3>
          <p className="en-muted" style={{ margin: 0 }}>
            Save once per class per day; re-saving the same day updates existing records.
          </p>
        </div>
        <span className="en-badge">
          {summary.present} present · {summary.absent} absent · {summary.late} late ·{' '}
          {summary.excused} excused
        </span>
      </div>

      {note && <div className="en-alert">{note}</div>}
      {error && <div className="en-alert en-alert--error">{error}</div>}

      <div className="en-attendance-controls">
        <label className="en-field">
          <span className="en-label">Class</span>
          <select className="en-input" value={classId} onChange={(e) => setClassId(e.target.value)}>
            <option value="">Select a class</option>
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name}
              </option>
            ))}
          </select>
        </label>
        <label className="en-field">
          <span className="en-label">Date</span>
          <input
            className="en-input"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        {canManage && (
          <div className="en-attendance-bulk">
            <button type="button" className="btn-secondary" onClick={() => setAll('present')}>
              All present
            </button>
            <button type="button" className="btn-secondary" onClick={() => setAll('absent')}>
              All absent
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <p className="en-muted">Loading roster…</p>
      ) : !classId ? (
        <div className="en-empty">
          <strong>Select a class to take attendance.</strong>
          <span>Create classes in Setup → Onboarding Assistant if none exist.</span>
        </div>
      ) : roster.length === 0 ? (
        <div className="en-empty">
          <strong>No students in this class yet.</strong>
          <span>Add students and assign them to this class in the Students tab.</span>
        </div>
      ) : (
        <>
          <div className="en-table-wrap">
            <table className="en-data-table">
              <thead>
                <tr>
                  <th>Admission no.</th>
                  <th>Student</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {roster.map((student) => (
                  <tr key={student.id}>
                    <td>
                      <code>{student.admission_no}</code>
                    </td>
                    <td>{student.full_name}</td>
                    <td>
                      <select
                        className="en-input"
                        style={{ maxWidth: '160px' }}
                        value={statuses[student.id] ?? 'present'}
                        onChange={(e) =>
                          setStatuses((current) => ({
                            ...current,
                            [student.id]: e.target.value as AttendanceStatus,
                          }))
                        }
                        disabled={!canManage}
                        aria-label={`Attendance for ${student.full_name}`}
                      >
                        {STATUS_OPTIONS.map((status) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {canManage && (
            <div className="en-attendance-save">
              <button type="button" className="btn-gold" onClick={() => void save()} disabled={busy}>
                {busy ? 'Saving…' : 'Save attendance'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
