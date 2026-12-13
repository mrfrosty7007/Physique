import { describe, expect, it } from 'vitest';
import { extractPhotoExifDate } from '../exif';
import { MAX_IMAGE_SIZE_BYTES, validateImageFile } from '../validation';

function buildMinimalPngFile(name = 'photo.png'): File {
  const pngHeader = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  ]);
  return new File([pngHeader], name, { type: 'image/png', lastModified: Date.now() });
}

/**
 * Builds a minimal JPEG with an EXIF APP1 segment containing DateTimeOriginal.
 */
function buildJpegWithExifDate(exifDateStr: string, name = 'gym.jpg'): File {
  const asciiBytes = Array.from(exifDateStr).map((ch) => ch.charCodeAt(0));
  asciiBytes.push(0); // null terminator (20 bytes total for "YYYY:MM:DD HH:MM:SS\0")

  // TIFF Header (little-endian "II", 42, IFD0 offset 8)
  const tiff = [
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00,
    // IFD0: 1 entry -> ExifIFD pointer (tag 0x8769, type LONG=4, count=1, value=26)
    0x01, 0x00,
    0x69, 0x87, 0x04, 0x00, 0x01, 0x00, 0x00, 0x00, 0x1a, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, // next IFD = 0
    // ExifIFD at offset 26: 1 entry -> DateTimeOriginal (tag 0x9003, type ASCII=2, count=20, offset=44)
    0x01, 0x00,
    0x03, 0x90, 0x02, 0x00, asciiBytes.length, 0x00, 0x00, 0x00, 0x2c, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, // next IFD = 0
    ...asciiBytes,
  ];

  const app1Payload = [
    0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // "Exif\0\0"
    ...tiff,
  ];
  const app1Len = app1Payload.length + 2;

  const jpegBytes = new Uint8Array([
    0xff, 0xd8, // SOI
    0xff, 0xe1, (app1Len >> 8) & 0xff, app1Len & 0xff,
    ...app1Payload,
    0xff, 0xd9, // EOI
  ]);

  return new File([jpegBytes], name, { type: 'image/jpeg' });
}

describe('validateImageFile', () => {
  it('accepts valid PNG signature and MIME type', async () => {
    const file = buildMinimalPngFile();
    const res = await validateImageFile(file);
    expect(res.valid).toBe(true);
    expect(res.mimeType).toBe('image/png');
  });

  it('rejects empty files and oversized files', async () => {
    const empty = new File([], 'empty.jpg', { type: 'image/jpeg' });
    expect((await validateImageFile(empty)).valid).toBe(false);

    const fakeLarge = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'big.jpg', {
      type: 'image/jpeg',
    });
    Object.defineProperty(fakeLarge, 'size', { value: MAX_IMAGE_SIZE_BYTES + 1 });
    const bigRes = await validateImageFile(fakeLarge);
    expect(bigRes.valid).toBe(false);
    expect(bigRes.error).toContain('25 MB');
  });

  it('rejects mismatched extension vs magic bytes', async () => {
    const pngBytesLabeledJpg = new File(
      [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
      'spoof.jpg',
      { type: 'image/jpeg' }
    );
    const res = await validateImageFile(pngBytesLabeledJpg);
    expect(res.valid).toBe(false);
  });

  it('rejects arbitrary bytes with an image extension and accepts signatures with missing MIME metadata', async () => {
    const spoof = new File(['not an image'], 'spoof.jpg', { type: '' });
    expect((await validateImageFile(spoof)).valid).toBe(false);

    const realSignature = new File([
      new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    ], 'camera-export.bin', { type: '' });
    const result = await validateImageFile(realSignature);
    expect(result.valid).toBe(true);
    expect(result.mimeType).toBe('image/png');
  });

  it('explains HEIC browser limitation clearly', async () => {
    const heic = new File([new Uint8Array([1, 2, 3, 4])], 'iphone.heic', {
      type: 'image/heic',
    });
    const res = await validateImageFile(heic);
    expect(res.valid).toBe(false);
    expect(res.error).toContain('HEIC');
  });
});

describe('extractPhotoExifDate', () => {
  it('returns missing and null date when image has no EXIF metadata (never assumes today)', async () => {
    const png = buildMinimalPngFile();
    const exif = await extractPhotoExifDate(png);
    expect(exif.status).toBe('missing');
    expect(exif.takenDate).toBeNull();
  });

  it('extracts DateTimeOriginal from JPEG EXIF header', async () => {
    const jpeg = buildJpegWithExifDate('2025:09:14 07:30:15');
    const exif = await extractPhotoExifDate(jpeg);
    expect(exif.status).toBe('found');
    expect(exif.takenDate).toBe('2025-09-14');
    expect(exif.takenTime).toBe('07:30:15');
    expect(exif.sourceTag).toBe('DateTimeOriginal');
  });

  it('rejects corrupt EXIF dates instead of returning today', async () => {
    const corrupt = buildJpegWithExifDate('0000:00:00 00:00:00');
    const exif = await extractPhotoExifDate(corrupt);
    expect(exif.takenDate).toBeNull();
    expect(exif.status).not.toBe('found');
  });

  it('rejects invalid time components and trailing garbage in EXIF dates', async () => {
    const invalidTime = buildJpegWithExifDate('2025:09:14 29:70:99');
    const trailing = buildJpegWithExifDate('2025:09:14 07:30:15garbage');
    expect((await extractPhotoExifDate(invalidTime)).status).toBe('invalid');
    expect((await extractPhotoExifDate(trailing)).status).toBe('invalid');
  });
});
