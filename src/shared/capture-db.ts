import type { CaptureRecord } from './capture-types';

const DB_NAME = 'printpilot_captures_db';
const DB_VERSION = 1;
const STORE_NAME = 'captures';
const MAX_STORED_CAPTURES = 8;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('capturedAtIso', 'capturedAtIso', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function saveCaptureRecord(record: CaptureRecord): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save capture'));
    });

    // Prune oldest captures beyond MAX_STORED_CAPTURES to keep disk usage modest
    await pruneOldCaptures(db);
  } finally {
    db.close();
  }
}

async function pruneOldCaptures(db: IDBDatabase): Promise<void> {
  const allKeys = await new Promise<Array<{ id: string; capturedAtIso: string }>>(
    (resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const records = (req.result as CaptureRecord[]).map((r) => ({
          id: r.id,
          capturedAtIso: r.capturedAtIso,
        }));
        resolve(records);
      };
      req.onerror = () => reject(req.error);
    },
  );

  if (allKeys.length <= MAX_STORED_CAPTURES) return;

  allKeys.sort((a, b) => b.capturedAtIso.localeCompare(a.capturedAtIso));
  const toDelete = allKeys.slice(MAX_STORED_CAPTURES);

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    for (const item of toDelete) {
      store.delete(item.id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getCaptureRecord(id: string): Promise<CaptureRecord | null> {
  const db = await openDb();
  try {
    return await new Promise<CaptureRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve((req.result as CaptureRecord | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('Failed to read capture'));
    });
  } finally {
    db.close();
  }
}

export async function deleteCaptureRecord(id: string): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to delete capture'));
    });
  } finally {
    db.close();
  }
}

export async function listRecentCaptures(): Promise<Pick<CaptureRecord, 'id' | 'title' | 'capturedAtIso'>[]> {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const rows: Pick<CaptureRecord, 'id' | 'title' | 'capturedAtIso'>[] = [];
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).index('capturedAtIso').openCursor(null, 'prev');
      tx.onabort = () => reject(tx.error);
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return resolve(rows);
        const { id, title, capturedAtIso, recent } = cursor.value as CaptureRecord;
        // Legacy records have no private-browsing marker.
        if (recent) rows.push({ id, title, capturedAtIso });
        cursor.continue();
      };
    });
  } finally {
    db.close();
  }
}
