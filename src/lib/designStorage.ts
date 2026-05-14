import type { AlbumDesign } from '../types/album';

const DB_NAME = 'safarnama-album-builder';
const DB_VERSION = 1;
const DESIGN_STORE = 'album-designs';
const LEGACY_LOCAL_STORAGE_KEY = 'safarnama_album_designs';

let dbPromise: Promise<IDBDatabase> | null = null;

function ensureIndexedDbAvailable() {
  if (typeof indexedDB === 'undefined') {
    throw new Error('IndexedDB is not available in this browser. Please use a modern browser to save album designs.');
  }
}

function openAlbumBuilderDb() {
  ensureIndexedDbAvailable();

  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(DESIGN_STORE)) {
        const store = db.createObjectStore(DESIGN_STORE, { keyPath: 'designId' });
        store.createIndex('createdAt', 'createdAt');
        store.createIndex('productHandle', 'productHandle');
      }
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject(request.error ?? new Error('Unable to open local album design database.'));
    };

    request.onblocked = () => {
      reject(new Error('Album design database is blocked. Close other tabs for this site and try again.'));
    };
  });

  return dbPromise;
}

function runDesignTransaction<T>(
  mode: IDBTransactionMode,
  callback: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openAlbumBuilderDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const transaction = db.transaction(DESIGN_STORE, mode);
        const store = transaction.objectStore(DESIGN_STORE);
        const request = callback(store);

        request.onsuccess = () => {
          resolve(request.result);
        };

        request.onerror = () => {
          reject(request.error ?? new Error('Unable to complete album design storage request.'));
        };

        transaction.onerror = () => {
          reject(transaction.error ?? new Error('Unable to save album design.'));
        };
      })
  );
}

export async function saveAlbumDesign(design: AlbumDesign) {
  await runDesignTransaction('readwrite', (store) => store.put(design));

  // The previous MVP used localStorage for full image/design payloads.
  // Clear it so old large data does not keep causing quota problems.
  try {
    localStorage.removeItem(LEGACY_LOCAL_STORAGE_KEY);
  } catch {
    // Ignored. IndexedDB is now the source of truth for saved designs.
  }
}

export function getAlbumDesign(designId: string) {
  return runDesignTransaction<AlbumDesign | undefined>('readonly', (store) => store.get(designId));
}

export function deleteAlbumDesign(designId: string) {
  return runDesignTransaction<undefined>('readwrite', (store) => store.delete(designId));
}
