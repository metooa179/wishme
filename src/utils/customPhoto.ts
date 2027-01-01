const CUSTOM_PHOTO_STORAGE_KEY = 'holo-custom-photo-v1';
const MAX_DIMENSION = 960;

export function loadSavedCustomPhoto(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CUSTOM_PHOTO_STORAGE_KEY);
    if (!raw || !raw.startsWith('data:image/')) return null;
    return raw;
  } catch {
    return null;
  }
}

export function saveCustomPhoto(dataUrl: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(CUSTOM_PHOTO_STORAGE_KEY, dataUrl);
    return true;
  } catch {
    // Storage quota exceeded — caller still keeps photo active in memory for this session.
    return false;
  }
}

export function clearCustomPhoto(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(CUSTOM_PHOTO_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Resizes and encodes an uploaded image client-side so it fits comfortably inside
 * browser memory and localStorage while staying crisp on the hologram stage and posters.
 */
export function processCustomPhotoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file.'));
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, MAX_DIMENSION / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
        const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        URL.revokeObjectURL(objectUrl);

        // Preserve alpha when encoding WebP; fall back to JPEG if WebP encoding isn't supported.
        let dataUrl = canvas.toDataURL('image/webp', 0.86);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.86);
        }
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err instanceof Error ? err : new Error('Failed to process photo.'));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode the selected image.'));
    };
    img.src = objectUrl;
  });
}
