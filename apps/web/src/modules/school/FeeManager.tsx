import { useCallback, useEffect, useState } from 'react';

interface FeeManagerProps {
  token: string;
}

interface InvoiceRow {
  id: string;
  title: string;
  amount_cents: number;
  paid_cents: number;
  currency: string;
  status: string;
  student_name: string;
}

interface StudentRow {
  id: string;
  full_name: string;
  admission_no: string;
}

function formatCurrency(cents: number, currency = 'USD') {
  return (cents / 100).toLocaleString('en-US', { style: 'currency', currency });
}

export function FeeManager({ token }: FeeManagerProps) {
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [studentId, setStudentId] = useState('');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const authHeaders = { Authorization: `Bearer ${token}` };

  const load = useCallback(async () => {
    try {
      const [invoiceRes, studentRes] = await Promise.all([
        fetch('/api/school/invoices', { headers: authHeaders }),
        fetch('/api/school/students', { headers: authHeaders }),
      ]);
      if (!invoiceRes.ok) throw new Error('Unable to load invoices');
      const invoiceData = (await invoiceRes.json()) as { invoices: InvoiceRow[] };
      setInvoices(invoiceData.invoices ?? []);
      if (studentRes.ok) {
        const studentData = (await studentRes.json()) as { students: StudentRow[] };
        setStudents(studentData.students ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load invoices');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function createInvoice(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNote('');
    setBusy(true);
    const res = await fetch('/api/school/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({
        studentId,
        title: title.trim(),
        amountCents: Math.round(Number(amount) * 100),
        currency,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    setBusy(false);
    if (!res.ok) {
      setError(data.error ?? 'Could not create this invoice.');
      return;
    }
    setTitle('');
    setAmount('');
    setNote('Invoice created.');
    await load();
  }

  async function recordPayment(invoice: InvoiceRow) {
    const input = window.prompt(
      `Amount received for ${invoice.title} (${invoice.currency}):`,
      ((invoice.amount_cents - invoice.paid_cents) / 100).toFixed(2),
    );
    if (input === null) return;
    const amountCents = Math.round(Number(input) * 100);
    if (!Number.isFinite(amountCents) || amountCents <= 0) {
      setError('Enter a positive payment amount.');
      return;
    }
    setError('');
    const res = await fetch(`/api/school/invoices/${invoice.id}/payments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({ amountCents }),
    });
    const data = (await res.json().catch(() => ({}))) as { receiptNo?: string; error?: string };
    if (!res.ok) {
      setError(data.error ?? 'Could not record this payment.');
      return;
    }
    setNote(`Payment recorded. Receipt ${data.receiptNo ?? ''}.`);
    await load();
  }

  return (
    <div className="en-panel">
      <div className="en-panel__head">
        <div>
          <h3 className="en-panel__title" style={{ marginBottom: '0.25rem' }}>
            Fee invoices ({invoices.length})
          </h3>
          <p className="en-muted" style={{ margin: 0 }}>
            Record invoices and payments; parents see only their own linked children.
          </p>
        </div>
      </div>

      {note && <div className="en-alert">{note}</div>}
      {error && <div className="en-alert en-alert--error">{error}</div>}

      <form className="en-invoice-form" onSubmit={(e) => void createInvoice(e)}>
        <label className="en-field">
          <span className="en-label">Student</span>
          <select
            className="en-input"
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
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
          <span className="en-label">Invoice title</span>
          <input
            className="en-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Term 2 tuition"
            required
          />
        </label>
        <label className="en-field">
          <span className="en-label">Amount</span>
          <input
            className="en-input"
            type="number"
            min={0}
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="150.00"
            required
          />
        </label>
        <label className="en-field" style={{ maxWidth: '110px' }}>
          <span className="en-label">Currency</span>
          <input
            className="en-input"
            value={currency}
            onChange={(e) => setCurrency(e.target.value.toUpperCase().slice(0, 3))}
            maxLength={3}
          />
        </label>
        <button type="submit" className="btn-gold" disabled={busy || students.length === 0}>
          {busy ? 'Creating…' : 'Create invoice'}
        </button>
      </form>

      {students.length === 0 && (
        <p className="en-help" style={{ marginBottom: '0.75rem' }}>
          Add a student first, then create an invoice for them.
        </p>
      )}

      <div className="en-table-wrap">
        <table className="en-data-table">
          <thead>
            <tr>
              <th>Student</th>
              <th>Title</th>
              <th>Amount</th>
              <th>Paid</th>
              <th>Status</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {invoices.map((invoice) => (
              <tr key={invoice.id}>
                <td>{invoice.student_name}</td>
                <td>{invoice.title}</td>
                <td>{formatCurrency(invoice.amount_cents, invoice.currency)}</td>
                <td>{formatCurrency(invoice.paid_cents, invoice.currency)}</td>
                <td>
                  <span className={`en-status-pill ${invoice.status === 'paid' ? 'active' : 'pending'}`}>
                    {invoice.status}
                  </span>
                </td>
                <td>
                  <div className="en-row-actions">
                    {invoice.status !== 'paid' && (
                      <button
                        type="button"
                        className="en-link-btn"
                        onClick={() => void recordPayment(invoice)}
                      >
                        Record payment
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {invoices.length === 0 && (
              <tr>
                <td colSpan={6}>
                  <span className="en-muted">No fee invoices yet.</span>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
