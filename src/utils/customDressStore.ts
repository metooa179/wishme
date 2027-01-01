export interface CustomDressItem {
  id: string;
  labelEn: string;
  labelHi: string;
  styleEn: string;
  styleHi: string;
  category: 'western' | 'traditional';
  accentHex: string;
  imageDataUrl: string;
  hasCutout?: boolean;
  cloudSynced?: boolean;
  sortOrder?: number;
  createdAt: number;
}

export function sortCustomDresses(list: CustomDressItem[]): CustomDressItem[] {
  return [...list].sort((a, b) => {
    const oa = typeof a.sortOrder === 'number' ? a.sortOrder : Number.MAX_SAFE_INTEGER;
    const ob = typeof b.sortOrder === 'number' ? b.sortOrder : Number.MAX_SAFE_INTEGER;
    if (oa !== ob) return oa - ob;
    return (b.createdAt ?? 0) - (a.createdAt ?? 0);
  });
}

const DB_NAME = 'holo-custom-dresses-db';
const DB_VERSION = 1;
const STORE_NAME = 'dresses';

const BG_DB_NAME = 'holo-custom-bg-db';
const BG_STORE_NAME = 'backgrounds';
const BG_KEY = 'active-stage-bg';

function openDressDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open custom dress store.'));
  });
}

function openBgDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const req = indexedDB.open(BG_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(BG_STORE_NAME)) {
        db.createObjectStore(BG_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open custom background store.'));
  });
}

export async function loadAllCustomDresses(): Promise<CustomDressItem[]> {
  try {
    const db = await openDressDb();
    return await new Promise<CustomDressItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? (req.result as CustomDressItem[]) : [];
        resolve(sortCustomDresses(list));
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to read custom dresses.'));
    });
  } catch {
    return [];
  }
}

export async function saveCustomDress(item: CustomDressItem): Promise<void> {
  const db = await openDressDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save custom dress.'));
  });
}

export async function deleteCustomDress(id: string): Promise<void> {
  const db = await openDressDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete custom dress.'));
  });
}

export async function clearAllCustomDresses(): Promise<void> {
  const db = await openDressDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to clear custom dresses.'));
  });
}

export async function loadCustomBackgroundImage(): Promise<string | null> {
  try {
    const db = await openBgDb();
    return await new Promise<string | null>((resolve) => {
      const tx = db.transaction(BG_STORE_NAME, 'readonly');
      const req = tx.objectStore(BG_STORE_NAME).get(BG_KEY);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveCustomBackgroundImage(dataUrl: string): Promise<void> {
  const db = await openBgDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(BG_STORE_NAME, 'readwrite');
    tx.objectStore(BG_STORE_NAME).put(dataUrl, BG_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save custom background.'));
  });
}

export async function clearCustomBackgroundImage(): Promise<void> {
  const db = await openBgDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(BG_STORE_NAME, 'readwrite');
    tx.objectStore(BG_STORE_NAME).delete(BG_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to clear custom background.'));
  });
}

export function compressDressFileToDataUrl(file: File, maxDim = 960): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Empty image file.'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        try {
          resolve(canvas.toDataURL('image/png'));
        } catch {
          resolve(src);
        }
      };
      img.onerror = () => reject(new Error('Could not decode image file.'));
      img.src = src;
    };
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });
}

export function compressBackgroundFileToDataUrl(file: File, maxDim = 1600): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Empty image file.'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        try {
          const webp = canvas.toDataURL('image/webp', 0.82);
          resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.82));
        } catch {
          resolve(src);
        }
      };
      img.onerror = () => reject(new Error('Could not decode background image.'));
      img.src = src;
    };
    reader.onerror = () => reject(new Error('Could not read background image.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Produces a compact WebP/JPEG data URL under ~400KB so custom dresses can
 * safely sync through Firestore documents across devices.
 * Direct HTTPS URLs are preserved as-is.
 */
export async function compressDressForCloud(src: string, maxBytes = 420_000): Promise<string> {
  if (/^https:\/\//i.test(src.trim())) {
    return src.trim();
  }
  if (src.length <= maxBytes && /^data:image\/(webp|png|jpeg);base64,/i.test(src)) {
    return src;
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const dims = [640, 520, 420, 340];
      const qualities = [0.78, 0.66, 0.54, 0.42];
      for (const maxDim of dims) {
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        for (const q of qualities) {
          try {
            const webp = canvas.toDataURL('image/webp', q);
            if (webp.startsWith('data:image/webp;base64,') && webp.length <= maxBytes) {
              resolve(webp);
              return;
            }
          } catch {
            // Fall through to JPEG
          }
          try {
            const jpeg = canvas.toDataURL('image/jpeg', q);
            if (jpeg.startsWith('data:image/jpeg;base64,') && jpeg.length <= maxBytes) {
              resolve(jpeg);
              return;
            }
          } catch {
            // Continue smaller
          }
        }
      }
      reject(new Error('Image is too large to sync across devices. Use a smaller image or HTTPS URL.'));
    };
    img.onerror = () => reject(new Error('Could not decode image for cloud sync.'));
    img.src = src;
  });
}
