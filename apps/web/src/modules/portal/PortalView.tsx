import { useCallback, useEffect, useState } from 'react';
import type { Role } from '@school/shared';

interface PortalViewProps {
  token: string;
  role: Role;
}

interface ChildRow {
  id: string;
  admission_no: string;
  full_name: string;
  status: string;
  class_name: string | null;
  relationship: string;
}

interface StudentProfile {
  id: string;
  admission_no: string;
  full_name: string;
  status: string;
  class_name: string | null;
}

interface ReportCardRow {
  id: string;
  total_score: number;
  average_score: number;
  remarks: string;
  published: number;
  term_name: string;
  session_name: string;
}

interface AttendanceRow {
  attendance_date: string;
  status: string;
}

interface InvoiceRow {
  id: string;
  title: string;
  amount_cents: number;
  paid_cents: number;
  currency: string;
  status: string;
  due_date: string | null;
}

interface AnnouncementRow {
  id: string;
  title: string;
  body: string;
  created_at: string;
}

function money(cents: number, currency = 'USD') {
  return (cents / 100).toLocaleString('en-US', { style: 'currency', currency });
}

/** Format date-only SQL values without shifting across time zones. */
function formatDay(value: string | null | undefined) {
  if (!value) return '—';
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return value;
  return new Date(year, month - 1, day).toLocaleDateString();
}

function attendanceRate(rows: AttendanceRow[]) {
  if (rows.length === 0) return '—';
  const present = rows.filter((row) => row.status === 'present' || row.status === 'late').length;
  return `${Math.round((present / rows.length) * 100)}%`;
}

function averageScore(rows: ReportCardRow[]) {
  if (rows.length === 0) return '—';
  const average = rows.reduce((sum, row) => sum + Number(row.average_score || 0), 0) / rows.length;
  return average.toFixed(1);
}

function outstanding(invoices: InvoiceRow[]) {
  const total = invoices.reduce(
    (sum, invoice) => sum + Math.max(0, invoice.amount_cents - invoice.paid_cents),
    0,
  );
  return money(total, invoices[0]?.currency ?? 'USD');
}

export function PortalView({ token, role }: PortalViewProps) {
  const isParent = role === 'parent';
  const [children, setChildren] = useState<ChildRow[]>([]);
  const [selectedChild, setSelectedChild] = useState<string>('');
  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [reportCards, setReportCards] = useState<ReportCardRow[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRow[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const authHeaders = { Authorization: `Bearer ${token}` };

  const loadChild = useCallback(
    async (studentId: string) => {
      setLoading(true);
      setError('');
      try {
        const [reportRes, attendanceRes, invoiceRes] = await Promise.all([
          fetch(`/api/portal/parent/children/${studentId}/report-cards`, { headers: authHeaders }),
          fetch(`/api/portal/parent/children/${studentId}/attendance`, { headers: authHeaders }),
          fetch(`/api/portal/parent/children/${studentId}/invoices`, { headers: authHeaders }),
        ]);
        const reportData = reportRes.ok
          ? ((await reportRes.json()) as { reportCards: ReportCardRow[] })
          : { reportCards: [] };
        const attendanceData = attendanceRes.ok
          ? ((await attendanceRes.json()) as { attendance: AttendanceRow[] })
          : { attendance: [] };
        const invoiceData = invoiceRes.ok
          ? ((await invoiceRes.json()) as { invoices: InvoiceRow[] })
          : { invoices: [] };
        setReportCards(reportData.reportCards ?? []);
        setAttendance(attendanceData.attendance ?? []);
        setInvoices(invoiceData.invoices ?? []);
      } catch {
        setError('Could not load this child’s records.');
      } finally {
        setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [token],
  );

  const loadStudent = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [meRes, reportRes, attendanceRes, announcementRes, invoiceRes] = await Promise.all([
        fetch('/api/portal/student/me', { headers: authHeaders }),
        fetch('/api/portal/student/report-cards', { headers: authHeaders }),
        fetch('/api/portal/student/attendance', { headers: authHeaders }),
        fetch('/api/portal/student/announcements', { headers: authHeaders }),
        fetch('/api/portal/student/invoices', { headers: authHeaders }),
      ]);
      if (!meRes.ok) throw new Error('Student record not found');
      const me = (await meRes.json()) as { student: StudentProfile };
      setStudent(me.student);
      if (reportRes.ok) {
        const data = (await reportRes.json()) as { reportCards: ReportCardRow[] };
        setReportCards(data.reportCards ?? []);
      }
      if (attendanceRes.ok) {
        const data = (await attendanceRes.json()) as { attendance: AttendanceRow[] };
        setAttendance(data.attendance ?? []);
      }
      if (announcementRes.ok) {
        const data = (await announcementRes.json()) as { announcements: AnnouncementRow[] };
        setAnnouncements(data.announcements ?? []);
      }
      if (invoiceRes.ok) {
        const data = (await invoiceRes.json()) as { invoices: InvoiceRow[] };
        setInvoices(data.invoices ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your portal records.');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    if (!isParent) {
      void loadStudent();
      return;
    }
    fetch('/api/portal/parent/children', { headers: authHeaders })
      .then(async (res) => {
        if (!res.ok) throw new Error('Unable to load children');
        return (await res.json()) as { children: ChildRow[] };
      })
      .then(async (data) => {
        setChildren(data.children ?? []);
        const first = data.children?.[0]?.id;
        if (first) {
          setSelectedChild(first);
          await loadChild(first);
        } else {
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Unable to load children');
        setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isParent, loadChild, loadStudent]);

  if (isParent && children.length === 0 && !loading && !error) {
    return (
      <div className="en-panel">
        <h3 className="en-panel__title">Parent Portal</h3>
        <div className="en-empty">
          <strong>No children are linked to this account yet.</strong>
          <span>Ask your school administrator to link your account to your child&apos;s record.</span>
        </div>
      </div>
    );
  }

  return (
    <div className="en-panel">
      <div className="en-panel__head">
        <div>
          <h3 className="en-panel__title" style={{ marginBottom: '0.25rem' }}>
            {isParent ? 'Parent Portal' : 'Student Portal'}
          </h3>
          <p className="en-muted" style={{ margin: 0 }}>
            {isParent
              ? 'Only records for your linked children are visible here.'
              : 'Your own results, attendance, and announcements.'}
          </p>
        </div>
        {isParent && children.length > 1 && (
          <select
            className="en-input"
            style={{ maxWidth: '240px' }}
            value={selectedChild}
            onChange={(e) => {
              setSelectedChild(e.target.value);
              void loadChild(e.target.value);
            }}
            aria-label="Select a child"
          >
            {children.map((child) => (
              <option key={child.id} value={child.id}>
                {child.full_name}
              </option>
            ))}
          </select>
        )}
      </div>

      {error && <div className="en-alert en-alert--error">{error}</div>}

      {isParent && selectedChild && (
        <div className="en-child-chips" role="tablist" aria-label="Linked children">
          {children.map((child) => (
            <button
              key={child.id}
              type="button"
              role="tab"
              aria-selected={selectedChild === child.id}
              className={`en-child-chip${selectedChild === child.id ? ' active' : ''}`}
              onClick={() => {
                setSelectedChild(child.id);
                void loadChild(child.id);
              }}
            >
              <strong>{child.full_name}</strong>
              <span>
                {child.class_name ?? 'No class'} · {child.relationship}
              </span>
            </button>
          ))}
        </div>
      )}

      {!isParent && student && (
        <div className="en-profile-strip">
          <div className="en-school-card__monogram" aria-hidden="true">
            {student.full_name.slice(0, 1).toUpperCase()}
          </div>
          <div>
            <strong>{student.full_name}</strong>
            <span>
              {student.admission_no} · {student.class_name ?? 'No class'} · {student.status}
            </span>
          </div>
        </div>
      )}

      {loading ? (
        <p className="en-muted">Loading portal records…</p>
      ) : (
        <>
          <div className="en-portal-stats">
            <div className="en-portal-stat">
              <span>Attendance</span>
              <strong>{attendanceRate(attendance)}</strong>
              <small>{attendance.length} recorded day{attendance.length === 1 ? '' : 's'}</small>
            </div>
            <div className="en-portal-stat">
              <span>Average score</span>
              <strong>{averageScore(reportCards)}</strong>
              <small>
                {reportCards.length} published report card{reportCards.length === 1 ? '' : 's'}
              </small>
            </div>
            <div className="en-portal-stat">
              <span>Outstanding fees</span>
              <strong>{outstanding(invoices)}</strong>
              <small>{invoices.length} invoice{invoices.length === 1 ? '' : 's'}</small>
            </div>
          </div>

          <h4 className="en-portal-heading">Report cards</h4>
          {reportCards.length === 0 ? (
            <p className="en-muted">No published report cards yet.</p>
          ) : (
            <div className="en-table-wrap">
              <table className="en-data-table">
                <thead>
                  <tr>
                    <th>Term</th>
                    <th>Session</th>
                    <th>Total</th>
                    <th>Average</th>
                    <th>Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {reportCards.map((card) => (
                    <tr key={card.id}>
                      <td>{card.term_name}</td>
                      <td>{card.session_name}</td>
                      <td>{Number(card.total_score)}</td>
                      <td>{Number(card.average_score).toFixed(1)}</td>
                      <td>{card.remarks || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h4 className="en-portal-heading">Attendance</h4>
          {attendance.length === 0 ? (
            <p className="en-muted">No attendance records yet.</p>
          ) : (
            <ul className="en-attendance-list">
              {attendance.slice(0, 12).map((row) => (
                <li key={row.attendance_date}>
                  <span>{formatDay(row.attendance_date)}</span>
                  <span className={`en-status-pill ${row.status === 'present' ? 'active' : 'pending'}`}>
                    {row.status}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <h4 className="en-portal-heading">Fee invoices</h4>
          {invoices.length === 0 ? (
            <p className="en-muted">No fee invoices yet.</p>
          ) : (
            <div className="en-table-wrap">
              <table className="en-data-table">
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Amount</th>
                    <th>Paid</th>
                    <th>Status</th>
                    <th>Due</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((invoice) => (
                    <tr key={invoice.id}>
                      <td>{invoice.title}</td>
                      <td>{money(invoice.amount_cents, invoice.currency)}</td>
                      <td>{money(invoice.paid_cents, invoice.currency)}</td>
                      <td>
                        <span className={`en-status-pill ${invoice.status === 'paid' ? 'active' : 'pending'}`}>
                          {invoice.status}
                        </span>
                      </td>
                      <td>{invoice.due_date ? formatDay(invoice.due_date) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {!isParent && announcements.length > 0 && (
            <>
              <h4 className="en-portal-heading">Announcements</h4>
              <div className="en-portal-announcements">
                {announcements.slice(0, 5).map((announcement) => (
                  <div key={announcement.id}>
                    <strong>{announcement.title}</strong>
                    <p>{announcement.body}</p>
                    <span>{new Date(announcement.created_at).toLocaleDateString()}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
