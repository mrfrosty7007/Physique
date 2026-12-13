export const MAX_IMAGE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export const ACCEPTED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
] as const;

export type AcceptedMimeType = (typeof ACCEPTED_MIME_TYPES)[number];

const EXTENSION_TO_MIME: Record<string, AcceptedMimeType> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
};

const MIME_TO_EXTENSION: Record<AcceptedMimeType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
};

export interface ImageValidationResult {
  valid: boolean;
  mimeType: AcceptedMimeType | null;
  error: string | null;
}

function detectMimeFromMagicBytes(bytes: Uint8Array): AcceptedMimeType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  if (bytes.length >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (brand === 'avif' || brand === 'avis') {
      return 'image/avif';
    }
  }
  return null;
}

export async function validateImageFile(file: File): Promise<ImageValidationResult> {
  if (file.size === 0) {
    return { valid: false, mimeType: null, error: 'File is empty (0 bytes).' };
  }

  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return {
      valid: false,
      mimeType: null,
      error: `File exceeds the 25 MB limit (${(file.size / (1024 * 1024)).toFixed(1)} MB).`,
    };
  }

  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'heic' || ext === 'heif' || file.type === 'image/heic' || file.type === 'image/heif') {
    return {
      valid: false,
      mimeType: null,
      error:
        'HEIC/HEIF files cannot be rendered natively in all web browsers without lossy conversion. Please upload JPEG, PNG, WebP, or AVIF to preserve original quality.',
    };
  }

  const headerSlice = await file.slice(0, 16).arrayBuffer();
  const signatureMime = detectMimeFromMagicBytes(new Uint8Array(headerSlice));
  const declaredMime = ACCEPTED_MIME_TYPES.includes(file.type as AcceptedMimeType)
    ? (file.type as AcceptedMimeType)
    : EXTENSION_TO_MIME[ext] ?? null;

  const resolvedMime = signatureMime;
  if (!resolvedMime) {
    return {
      valid: false,
      mimeType: null,
      error: 'File contents are not a recognized JPEG, PNG, WebP, or AVIF image.',
    };
  }

  if (signatureMime && declaredMime && signatureMime !== declaredMime) {
    return {
      valid: false,
      mimeType: null,
      error: 'File content does not match its extension or declared image type.',
    };
  }

  return { valid: true, mimeType: resolvedMime, error: null };
}

export function getExtensionForMime(mimeType: string, fallbackFilename?: string): string {
  if (Object.prototype.hasOwnProperty.call(MIME_TO_EXTENSION, mimeType)) {
    return MIME_TO_EXTENSION[mimeType as AcceptedMimeType];
  }
  const ext = fallbackFilename?.split('.').pop()?.toLowerCase();
  return ext && ext.length <= 5 ? ext : 'jpg';
}

export async function readImageDimensions(
  file: File
): Promise<{ width: number | null; height: number | null }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise((resolve) => {
      let settled = false;
      const finish = (dims: { width: number | null; height: number | null }) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(dims);
      };

      // Give large camera originals time to decode on slower mobile devices.
      const timer = setTimeout(() => finish({ width: null, height: null }), 10000);
      const img = new Image();
      img.onload = () => {
        finish({
          width: img.naturalWidth || null,
          height: img.naturalHeight || null,
        });
      };
      img.onerror = () => finish({ width: null, height: null });
      img.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function computeFileFingerprint(file: File): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const buffer = await file.arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', buffer);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Fallback if subtle crypto fails in non-secure context
    }
  }
  return `meta:${file.name}:${file.size}:${file.lastModified}`;
}
