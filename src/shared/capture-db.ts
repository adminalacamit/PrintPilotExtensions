import type { CaptureRecord } from './capture-types';

const DB_NAME = 'printpilot_captures_db';
const STORE = 'captures';
const SUMMARY = 'captureSummaries';
const MAX_STORED_CAPTURES = 8;
const PRIVATE_TTL_MS = 15 * 60_000;

type Summary = Pick<CaptureRecord, 'id' | 'title' | 'capturedAtIso' | 'recent'> & { attempts: number };

function summary({ id, title, capturedAtIso, recent }: CaptureRecord): Summary {
  return { id, title: recent ? title : '', capturedAtIso, recent, attempts: 0 };
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      const summaries = db.createObjectStore(SUMMARY, { keyPath: 'id' });
      summaries.createIndex('capturedAtIso', 'capturedAtIso');
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
        return;
      }
      // Upgrade v1 once, one record at a time. Normal history reads never deserialize PNGs.
      const scan = req.transaction!.objectStore(STORE).openCursor();
      scan.onsuccess = () => {
        const cursor = scan.result;
        if (!cursor) return;
        summaries.put(summary(cursor.value));
        cursor.continue();
      };
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function transaction<T>(
  mode: IDBTransactionMode,
  start: (tx: IDBTransaction) => () => T,
): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction([STORE, SUMMARY], mode);
      tx.onabort = () => reject(tx.error);
      try {
        const result = start(tx);
        tx.oncomplete = () => resolve(result());
      } catch (error) {
        tx.abort();
        reject(error);
      }
    });
  } finally {
    db.close();
  }
}

function remove(tx: IDBTransaction, id: string): void {
  tx.objectStore(STORE).delete(id);
  tx.objectStore(SUMMARY).delete(id);
}

function expired(row: Summary): boolean {
  return row.recent === false && Date.parse(row.capturedAtIso) < Date.now() - PRIVATE_TTL_MS;
}

export function saveCaptureRecord(record: CaptureRecord): Promise<void> {
  return transaction('readwrite', (tx) => {
    tx.objectStore(STORE).add(record);
    const summaries = tx.objectStore(SUMMARY);
    summaries.add(summary(record));
    const scan = summaries.index('capturedAtIso').openCursor(null, 'prev');
    let count = 0;
    scan.onsuccess = () => {
      const cursor = scan.result;
      if (!cursor) return;
      const row: Summary = cursor.value;
      if (expired(row) || ++count > MAX_STORED_CAPTURES) remove(tx, row.id);
      cursor.continue();
    };
    return () => undefined;
  });
}

export function getCaptureRecord(id: string): Promise<CaptureRecord | null> {
  return transaction('readwrite', (tx) => {
    let capture: CaptureRecord | null = null;
    const meta = tx.objectStore(SUMMARY).get(id);
    meta.onsuccess = () => {
      if (!meta.result) return;
      if (expired(meta.result)) return remove(tx, id);
      const req = tx.objectStore(STORE).get(id);
      req.onsuccess = () => { capture = req.result ?? null; };
    };
    return () => capture;
  });
}

export function deleteCaptureRecord(id: string): Promise<void> {
  return transaction('readwrite', (tx) => {
    remove(tx, id);
    return () => undefined;
  });
}

export function listRecentCaptures(): Promise<Pick<CaptureRecord, 'id' | 'title' | 'capturedAtIso'>[]> {
  return transaction('readwrite', (tx) => {
    const rows: Pick<CaptureRecord, 'id' | 'title' | 'capturedAtIso'>[] = [];
    const req = tx.objectStore(SUMMARY).index('capturedAtIso').openCursor(null, 'prev');
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      const row: Summary = cursor.value;
      if (expired(row)) remove(tx, row.id);
      else if (row.recent) rows.push({ id: row.id, title: row.title, capturedAtIso: row.capturedAtIso });
      cursor.continue();
    };
    return () => rows;
  });
}

// Compare-and-set in one transaction. Reloads and other tabs cannot repeat a handoff
// silently, including when the browser stopped before receiving the desktop response.
export function handoffAttempts(id: string, expected?: number): Promise<number | null> {
  return transaction(expected === undefined ? 'readonly' : 'readwrite', (tx) => {
    const store = tx.objectStore(SUMMARY);
    const req = store.get(id);
    let result: number | null = null;
    req.onsuccess = () => {
      const row: Summary | undefined = req.result;
      if (!row) return;
      if (expected !== undefined) {
        if (row.attempts !== expected) return;
        row.attempts++;
        store.put(row);
      }
      result = row.attempts;
    };
    return () => result;
  });
}
