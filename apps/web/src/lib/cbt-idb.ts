import type { CbtSubmissionInput, SignedCbtPackage } from '@school/shared';

const DB_NAME = 'scholaos_cbt_offline';
const DB_VERSION = 1;

export interface OfflineAttemptState {
  examId: string;
  studentId: string;
  answers: Record<string, number>;
  startedAt: string;
  updatedAt: string;
  auditEvents: Array<{ eventType: string; metadata?: Record<string, unknown>; occurredAt: string }>;
}

export interface PendingSubmission extends CbtSubmissionInput {
  queuedAt: string;
  attempts: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('cbt_packages')) {
        db.createObjectStore('cbt_packages', { keyPath: 'payload.examId' });
      }
      if (!db.objectStoreNames.contains('cbt_attempts')) {
        db.createObjectStore('cbt_attempts', { keyPath: 'examId' });
      }
      if (!db.objectStoreNames.contains('cbt_sync_queue')) {
        db.createObjectStore('cbt_sync_queue', { keyPath: 'idempotencyKey' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = fn(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveOfflinePackage(pkg: SignedCbtPackage): Promise<void> {
  await withStore('cbt_packages', 'readwrite', (s) => s.put(pkg));
}

export async function listOfflinePackages(): Promise<SignedCbtPackage[]> {
  return await withStore<SignedCbtPackage[]>('cbt_packages', 'readonly', (s) => s.getAll());
}

export async function saveAttemptProgress(attempt: OfflineAttemptState): Promise<void> {
  await withStore('cbt_attempts', 'readwrite', (s) => s.put(attempt));
}

export async function getAttemptProgress(examId: string): Promise<OfflineAttemptState | undefined> {
  return await withStore<OfflineAttemptState | undefined>('cbt_attempts', 'readonly', (s) =>
    s.get(examId)
  );
}

export async function queueSubmission(submission: PendingSubmission): Promise<void> {
  await withStore('cbt_sync_queue', 'readwrite', (s) => s.put(submission));
}

export async function listPendingSubmissions(): Promise<PendingSubmission[]> {
  return await withStore<PendingSubmission[]>('cbt_sync_queue', 'readonly', (s) => s.getAll());
}

export async function removePendingSubmission(idempotencyKey: string): Promise<void> {
  await withStore('cbt_sync_queue', 'readwrite', (s) => s.delete(idempotencyKey));
}
