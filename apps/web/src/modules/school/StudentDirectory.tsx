import { useCallback, useEffect, useState } from 'react';

interface StudentDirectoryProps {
  token: string;
  canManage: boolean;
}

interface StudentRow {
  id: string;
  admission_no: string;
  full_name: string;
  class_name: string | null;
  status: string;
  user_id: string | null;
}

interface ClassRow {
  id: string;
  name: string;
}

export function StudentDirectory({ token, canManage }: StudentDirectoryProps) {
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [admissionNo, setAdmissionNo] = useState('');
  const [fullName, setFullName] = useState('');
  const [classId, setClassId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [accountStudentId, setAccountStudentId] = useState('');
  const [accountRole, setAccountRole] = useState<'student' | 'parent'>('student');
  const [accountName, setAccountName] = useState('');
  const [accountEmail, setAccountEmail] = useState('');
  const [accountPassword, setAccountPassword] = useState('');
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountNote, setAccountNote] = useState('');

  const authHeaders = { Authorization: `Bearer ${token}` };

  const load = useCallback(async () => {
    try {
      const [studentsRes, classesRes] = await Promise.all([
        fetch('/api/school/students', { headers: authHeaders }),
        fetch('/api/school/classes', { headers: authHeaders }),
      ]);
      if (!studentsRes.ok) throw new Error('Unable to load students');
      const studentsData = (await studentsRes.json()) as { students: StudentRow[] };
      setStudents(studentsData.students ?? []);
      if (classesRes.ok) {
        const classesData = (await classesRes.json()) as { classes: ClassRow[] };
        setClasses(classesData.classes ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load students');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function addStudent(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNote('');
    setBusy(true);
    const res = await fetch('/api/school/students', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({
        admissionNo: admissionNo.trim(),
        fullName: fullName.trim(),
        classId: classId || undefined,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    setBusy(false);
    if (!res.ok) {
      setError(data.error ?? 'Could not add this student.');
      return;
    }
    setAdmissionNo('');
    setFullName('');
    setNote('Student added.');
    await load();
  }

  async function createAccount(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setAccountNote('');
    setAccountBusy(true);
    const res = await fetch(`/api/school/students/${accountStudentId}/accounts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({
        role: accountRole,
        email: accountEmail.trim(),
        password: accountPassword,
        fullName: accountName.trim() || undefined,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      email?: string;
      role?: string;
      linkedExistingAccount?: boolean;
      error?: string;
    };
    setAccountBusy(false);
    if (!res.ok) {
      setError(data.error ?? 'Could not create the portal account.');
      return;
    }
    setAccountNote(
      data.linkedExistingAccount
        ? `Existing parent account linked to ${data.email}.`
        : `${data.role === 'parent' ? 'Parent' : 'Student'} login created for ${data.email}.`,
    );
    setAccountEmail('');
    setAccountPassword('');
    setAccountName('');
    await load();
  }

  return (
    <div className="en-panel">
      <div className="en-panel__head">
        <div>
          <h3 className="en-panel__title" style={{ marginBottom: '0.25rem' }}>
            Students ({students.length})
          </h3>
          <p className="en-muted" style={{ margin: 0 }}>
            Enrolment records are private to your institution.
          </p>
        </div>
      </div>

      {note && <div className="en-alert">{note}</div>}
      {error && <div className="en-alert en-alert--error">{error}</div>}

      {canManage && (
        <form className="en-student-form" onSubmit={(e) => void addStudent(e)}>
          <label className="en-field">
            <span className="en-label">Admission no.</span>
            <input
              className="en-input"
              value={admissionNo}
              onChange={(e) => setAdmissionNo(e.target.value)}
              placeholder="ADM-001"
              required
            />
          </label>
          <label className="en-field">
            <span className="en-label">Full name</span>
            <input
              className="en-input"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Student name"
              required
            />
          </label>
          <label className="en-field">
            <span className="en-label">Class</span>
            <select className="en-input" value={classId} onChange={(e) => setClassId(e.target.value)}>
              <option value="">No class yet</option>
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="btn-gold" disabled={busy}>
            {busy ? 'Adding…' : 'Add student'}
          </button>
        </form>
      )}

      {classes.length === 0 && canManage && (
        <p className="en-help" style={{ marginBottom: '0.75rem' }}>
          No classes yet. Create classes in Setup → Onboarding Assistant, then return here.
        </p>
      )}

      {canManage && students.length > 0 && (
        <details className="en-portal-accounts">
          <summary>
            <span>Create portal access</span>
            <span className="en-cycles__hint">Student or parent login</span>
          </summary>
          <div className="en-portal-accounts__body">
            {accountNote && <div className="en-alert">{accountNote}</div>}
            <form className="en-form-grid" onSubmit={(e) => void createAccount(e)}>
              <div className="en-field-row">
                <label className="en-field">
                  <span className="en-label">Student</span>
                  <select
                    className="en-input"
                    value={accountStudentId}
                    onChange={(e) => setAccountStudentId(e.target.value)}
                    required
                  >
                    <option value="">Select a student</option>
                    {students.map((student) => (
                      <option key={student.id} value={student.id}>
                        {student.full_name} ({student.admission_no})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="en-field">
                  <span className="en-label">Account type</span>
                  <select
                    className="en-input"
                    value={accountRole}
                    onChange={(e) => setAccountRole(e.target.value as 'student' | 'parent')}
                  >
                    <option value="student">Student login</option>
                    <option value="parent">Parent / guardian login</option>
                  </select>
                </label>
              </div>
              <div className="en-field-row">
                <label className="en-field">
                  <span className="en-label">
                    {accountRole === 'parent' ? 'Parent full name' : 'Display name (optional)'}
                  </span>
                  <input
                    className="en-input"
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    placeholder={accountRole === 'parent' ? 'Parent name' : 'Defaults to student name'}
                  />
                </label>
                <label className="en-field">
                  <span className="en-label">Email</span>
                  <input
                    className="en-input"
                    type="email"
                    value={accountEmail}
                    onChange={(e) => setAccountEmail(e.target.value)}
                    required
                  />
                </label>
              </div>
              <div className="en-field-row">
                <label className="en-field">
                  <span className="en-label">Temporary password</span>
                  <input
                    className="en-input"
                    type="password"
                    minLength={8}
                    value={accountPassword}
                    onChange={(e) => setAccountPassword(e.target.value)}
                    required
                  />
                  <span className="en-help">At least 8 characters. Share it securely.</span>
                </label>
                <div className="en-field" style={{ justifyContent: 'end' }}>
                  <button type="submit" className="btn-gold" disabled={accountBusy || !accountStudentId}>
                    {accountBusy ? 'Creating…' : 'Create login'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </details>
      )}

      <div className="en-table-wrap">
        <table className="en-data-table">
          <thead>
            <tr>
              <th>Admission no.</th>
              <th>Full name</th>
              <th>Class</th>
              <th>Status</th>
              <th>Portal</th>
            </tr>
          </thead>
          <tbody>
            {students.map((student) => (
              <tr key={student.id}>
                <td>
                  <code>{student.admission_no}</code>
                </td>
                <td>{student.full_name}</td>
                <td>{student.class_name ?? '—'}</td>
                <td>
                  <span className={`en-status-pill ${student.status === 'active' ? 'active' : 'inactive'}`}>
                    {student.status}
                  </span>
                </td>
                <td>
                  <span className={`en-status-pill ${student.user_id ? 'active' : 'pending'}`}>
                    {student.user_id ? 'Login active' : 'No login'}
                  </span>
                </td>
              </tr>
            ))}
            {students.length === 0 && (
              <tr>
                <td colSpan={5}>
                  <span className="en-muted">
                    No students enrolled yet. Add one above or enrol an accepted applicant from
                    Admissions.
                  </span>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
