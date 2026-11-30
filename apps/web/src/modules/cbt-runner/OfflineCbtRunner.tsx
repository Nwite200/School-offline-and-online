import { useCallback, useEffect, useState } from 'react';
import {
  generateCbtSigningKeyPair,
  signExamPackage,
  verifyExamPackage,
  type CbtExamPackagePayload,
  type Role,
  type SignedCbtPackage,
} from '@school/shared';
import {
  getAttemptProgress,
  listOfflinePackages,
  listPendingSubmissions,
  queueSubmission,
  removePendingSubmission,
  saveAttemptProgress,
  saveOfflinePackage,
  type PendingSubmission,
} from '../../lib/cbt-idb.js';

interface OfflineCbtRunnerProps {
  token: string | null;
  studentId: string;
  role?: Role;
}

export function OfflineCbtRunner({ token, studentId, role }: OfflineCbtRunnerProps) {
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [packages, setPackages] = useState<SignedCbtPackage[]>([]);
  const [activePkg, setActivePkg] = useState<SignedCbtPackage | null>(null);
  const [verified, setVerified] = useState<boolean | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [pendingQueue, setPendingQueue] = useState<PendingSubmission[]>([]);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [syncingPackages, setSyncingPackages] = useState(false);

  const refreshLocalState = useCallback(async () => {
    const [pkgs, queued] = await Promise.all([listOfflinePackages(), listPendingSubmissions()]);
    setPackages(pkgs);
    setPendingQueue(queued);
  }, []);

  const syncPendingQueue = useCallback(async () => {
    if (!navigator.onLine || !token) return;
    const queued = await listPendingSubmissions();
    for (const item of queued) {
      try {
        const res = await fetch('/api/cbt/submissions/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(item),
        });
        if (res.ok) {
          await removePendingSubmission(item.idempotencyKey);
        }
      } catch {
        // Keep in queue for next connectivity retry
      }
    }
    await refreshLocalState();
  }, [refreshLocalState, token]);

  const syncServerPackages = useCallback(async () => {
    if (!token || !navigator.onLine || role === 'parent') return;
    setSyncingPackages(true);
    try {
      const listUrl = role === 'student' ? '/api/portal/student/exams' : '/api/cbt/exams';
      const listRes = await fetch(listUrl, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!listRes.ok) {
        setStatusMessage('Could not load exams for this school. Try again when online.');
        return;
      }
      const listData = (await listRes.json()) as {
        exams?: Array<{ id: string; status: string }>;
      };
      const published = (listData.exams ?? []).filter((exam) => exam.status === 'published');
      let imported = 0;
      let rejected = 0;

      for (const exam of published) {
        const packageRes = await fetch(`/api/cbt/exams/${exam.id}/package`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!packageRes.ok) continue;
        const packageData = (await packageRes.json()) as { signedPackage: SignedCbtPackage };
        const pkg = packageData.signedPackage;
        const valid = await verifyExamPackage(pkg.payload, pkg.signature, pkg.publicKeyJwk);
        if (!valid) {
          rejected += 1;
          continue;
        }
        await saveOfflinePackage(pkg);
        imported += 1;
      }

      await refreshLocalState();
      if (rejected > 0) {
        setStatusMessage(
          `Imported ${imported} exam package${imported === 1 ? '' : 's'}; ${rejected} failed signature verification.`,
        );
      } else if (imported > 0) {
        setStatusMessage(
          `Downloaded ${imported} signed exam package${imported === 1 ? '' : 's'} for offline use.`,
        );
      } else if (published.length === 0) {
        setStatusMessage('No published exams are available to download yet.');
      } else {
        setStatusMessage('Exam packages are already up to date.');
      }
    } catch {
      setStatusMessage('Network error while downloading exams. Existing offline packages are unaffected.');
    } finally {
      setSyncingPackages(false);
    }
  }, [token, role, refreshLocalState]);

  useEffect(() => {
    if (token && navigator.onLine) void syncServerPackages();
  }, [token, syncServerPackages]);

  useEffect(() => {
    refreshLocalState();
    const handleOnline = () => {
      setIsOnline(true);
      void syncPendingQueue();
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [refreshLocalState, syncPendingQueue]);

  async function prepareDemoSignedPackage() {
    const { keyId, publicKeyJwk, privateKey } = await generateCbtSigningKeyPair();
    const payload: CbtExamPackagePayload = {
      schemaVersion: 1,
      examId: 'demo-math-101',
      institutionId: 'demo-institution',
      title: 'Mathematics Readiness Assessment (Offline Verified)',
      durationMinutes: 30,
      issuedAt: new Date().toISOString(),
      questions: [
        {
          id: 'q1',
          prompt: 'Which cryptographic property ensures an offline CBT package was not altered?',
          options: ['Digital signature verification', 'CSS minification', 'DNS caching', 'URL encoding'],
          correctIndex: 0,
          points: 5,
        },
        {
          id: 'q2',
          prompt: 'What prevents duplicate grading when an offline submission retries?',
          options: ['Browser cookies', 'Idempotency key', 'Page reload', 'Local font cache'],
          correctIndex: 1,
          points: 5,
        },
      ],
    };
    const signature = await signExamPackage(payload, privateKey);
    const pkg: SignedCbtPackage = {
      id: `pkg-${Date.now()}`,
      keyId,
      publicKeyJwk,
      payload,
      signature,
    };
    await saveOfflinePackage(pkg);
    await refreshLocalState();
    setStatusMessage('Signed CBT package prepared and cached in IndexedDB.');
  }

  async function openExam(pkg: SignedCbtPackage) {
    const isValid = await verifyExamPackage(pkg.payload, pkg.signature, pkg.publicKeyJwk);
    setVerified(isValid);
    if (!isValid) {
      setStatusMessage('SECURITY ALERT: Package signature verification failed.');
      return;
    }
    setActivePkg(pkg);
    const existing = await getAttemptProgress(pkg.payload.examId);
    if (existing) {
      setAnswers(existing.answers);
      setStatusMessage('Recovered in-progress answers from IndexedDB.');
    } else {
      setAnswers({});
      await saveAttemptProgress({
        examId: pkg.payload.examId,
        studentId,
        answers: {},
        startedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        auditEvents: [{ eventType: 'exam_started_offline', occurredAt: new Date().toISOString() }],
      });
    }
  }

  async function selectAnswer(questionId: string, optionIndex: number) {
    if (!activePkg) return;
    const nextAnswers = { ...answers, [questionId]: optionIndex };
    setAnswers(nextAnswers);
    const existing = await getAttemptProgress(activePkg.payload.examId);
    await saveAttemptProgress({
      examId: activePkg.payload.examId,
      studentId,
      answers: nextAnswers,
      startedAt: existing?.startedAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      auditEvents: [
        ...(existing?.auditEvents ?? []),
        { eventType: 'answer_saved', metadata: { questionId }, occurredAt: new Date().toISOString() },
      ],
    });
  }

  async function submitExam() {
    if (!activePkg) return;
    const existing = await getAttemptProgress(activePkg.payload.examId);
    const submission: PendingSubmission = {
      examId: activePkg.payload.examId,
      studentId,
      idempotencyKey: `${activePkg.payload.examId}:${studentId}:${existing?.startedAt ?? Date.now()}`,
      answers,
      startedAt: existing?.startedAt ?? new Date().toISOString(),
      submittedAt: new Date().toISOString(),
      auditEvents: existing?.auditEvents ?? [],
      queuedAt: new Date().toISOString(),
      attempts: 0,
    };
    await queueSubmission(submission);
    setActivePkg(null);
    await refreshLocalState();
    if (navigator.onLine && token) {
      await syncPendingQueue();
      setStatusMessage('Exam submitted and synced with server.');
    } else {
      setStatusMessage('Exam saved to offline sync queue. Will auto-sync when online.');
    }
  }

  return (
    <section className="content-band" aria-label="Offline-First CBT Runner">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
        <div>
          <h2>Offline-First CBT Runner</h2>
          <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
            Web Crypto ECDSA P-256 verification, IndexedDB recovery, and idempotent sync.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
          <span className={`pill ${isOnline ? '' : 'offline'}`}>
            {isOnline ? 'Online' : 'Offline Mode Active'}
          </span>
          <span className="pill">Pending Sync: {pendingQueue.length}</span>
        </div>
      </div>

      {statusMessage && (
        <div className="en-alert">{statusMessage}</div>
      )}

      {!activePkg ? (
        <div>
          <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn-primary" onClick={prepareDemoSignedPackage}>
              Prepare Signed Offline Package
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={!token || !isOnline || syncingPackages || role === 'parent'}
              onClick={() => void syncServerPackages()}
            >
              {syncingPackages ? 'Downloading…' : 'Sync School Exams'}
            </button>
            {pendingQueue.length > 0 && isOnline && token && (
              <button type="button" className="btn-secondary" onClick={() => void syncPendingQueue()}>
                Retry Sync Now
              </button>
            )}
          </div>
          {!token && (
            <p className="en-muted" style={{ marginBottom: '1rem' }}>
              Sign in to download your school&apos;s published, signed exams. The demo package below
              works offline without an account.
            </p>
          )}

          <div className="grid-3">
            {packages.map((pkg) => (
              <div key={pkg.id} className="card-flat">
                <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--ink-muted)' }}>
                  Key {pkg.keyId} · v{pkg.payload.schemaVersion}
                </div>
                <h3 style={{ marginTop: '0.4rem', fontSize: '1.05rem' }}>{pkg.payload.title}</h3>
                <p style={{ fontSize: '0.85rem', color: 'var(--ink-muted)' }}>
                  {pkg.payload.questions.length} questions · {pkg.payload.durationMinutes} min
                </p>
                <button type="button" className="btn-primary" onClick={() => void openExam(pkg)}>
                  Verify &amp; Start Exam
                </button>
              </div>
            ))}
            {packages.length === 0 && (
              <div className="card-flat">
                No offline exam packages cached yet. Click <strong>Prepare Signed Offline Package</strong> to test offline execution.
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="card-flat">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
            <h3>{activePkg.payload.title}</h3>
            <span className="pill">{verified ? 'Signature Verified' : 'Unverified'}</span>
          </div>
          {activePkg.payload.questions.map((q, idx) => (
            <fieldset key={q.id} style={{ border: '1px solid var(--border-subtle)', padding: '1rem', marginBottom: '1rem' }}>
              <legend style={{ fontWeight: 700, padding: '0 0.4rem' }}>
                Q{idx + 1}. {q.prompt}
              </legend>
              <div style={{ display: 'grid', gap: '0.5rem', marginTop: '0.5rem' }}>
                {q.options.map((opt, oIdx) => (
                  <label key={oIdx} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', cursor: 'pointer', margin: 0 }}>
                    <input
                      type="radio"
                      name={q.id}
                      checked={answers[q.id] === oIdx}
                      onChange={() => void selectAnswer(q.id, oIdx)}
                      style={{ width: 'auto' }}
                    />
                    <span>{opt}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <button type="button" className="btn-primary" onClick={() => void submitExam()}>
              Finish &amp; Queue Submission
            </button>
            <button type="button" className="btn-secondary" onClick={() => setActivePkg(null)}>
              Pause (Progress Saved)
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
