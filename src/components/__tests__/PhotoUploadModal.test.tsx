import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CreatePhotoInput } from '../../types/physique';
import { PhotoUploadModal } from '../PhotoUploadModal';

describe('PhotoUploadModal strict date policy', () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:mock-preview');
    URL.revokeObjectURL = vi.fn();
    vi.stubGlobal(
      'Image',
      class MockImage {
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        naturalWidth = 1080;
        naturalHeight = 1440;
        set src(_value: string) {
          queueMicrotask(() => this.onload?.());
        }
      }
    );
  });

  it('asks the user to pick a date instead of assuming today when EXIF date is absent', async () => {
    const onUploadBatch = vi.fn<
      (items: CreatePhotoInput[]) => Promise<void>
    >(async () => {});
    const onClose = vi.fn();

    render(
      <PhotoUploadModal
        open={true}
        defaultCategory="Front"
        onClose={onClose}
        onUploadBatch={onUploadBatch}
      />
    );

    const dialog = screen.getByRole('dialog');
    await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement));

    const pngHeader = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    ]);
    const fileWithoutExif = new File([pngHeader], 'no-exif-gym.png', {
      type: 'image/png',
      lastModified: Date.now(),
    });

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [fileWithoutExif] } });

    await waitFor(() => {
      expect(
        screen.getByText(/No EXIF date found in this image\. Please select the date\./i)
      ).toBeInTheDocument();
    }, { timeout: 5000 });

    const dateInput = screen.getByLabelText(/Photo Date/i) as HTMLInputElement;
    expect(dateInput.value).toBe('');

    const uploadBtn = screen.getByRole('button', { name: /Upload Photo/i });
    expect(uploadBtn).toBeDisabled();

    // User manually selects a historical date
    fireEvent.change(dateInput, { target: { value: '2026-06-15' } });

    await waitFor(() => {
      expect(uploadBtn).not.toBeDisabled();
    });

    fireEvent.click(uploadBtn);

    await waitFor(() => {
      expect(onUploadBatch).toHaveBeenCalledTimes(1);
    });

    const uploadedItems = onUploadBatch.mock.calls[0][0];
    expect(uploadedItems[0].takenDate).toBe('2026-06-15');
    expect(uploadedItems[0].dateSource).toBe('manual');
    expect(uploadedItems[0].validatedMimeType).toBe('image/png');
    expect(uploadedItems[0].file).toBe(fileWithoutExif);
    expect(uploadedItems[0].contentHash).toBeTruthy();
  });

  it('prevents duplicate selections and flags duplicates already in the vault', async () => {
    const pngHeader = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    ]);
    const file = new File([pngHeader], 'dup.png', {
      type: 'image/png',
      lastModified: 1700000000000,
    });

    const { computeFileFingerprint } = await import('../../utils/validation');
    const existingHash = await computeFileFingerprint(file);

    render(
      <PhotoUploadModal
        open={true}
        defaultCategory="Front"
        existingPhotos={[
          {
            id: 'existing-1',
            userId: 'u1',
            storagePath: 'u1/existing-1.png',
            takenDate: '2026-06-15',
            takenAt: '2026-06-15T12:00:00Z',
            dateSource: 'manual',
            category: 'Front',
            notes: '',
            originalFilename: 'dup.png',
            mimeType: 'image/png',
            fileSize: pngHeader.byteLength,
            contentHash: existingHash,
            width: 100,
            height: 100,
            createdAt: '2026-06-15T12:00:00Z',
            updatedAt: '2026-06-15T12:00:00Z',
          },
        ]}
        onClose={vi.fn()}
        onUploadBatch={vi.fn(async () => {})}
      />
    );

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(
        screen.getByText(/This exact photo is already in your vault\./i)
      ).toBeInTheDocument();
    });
  });

  it('flags byte-identical files in the same batch even when their names differ', async () => {
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 7]);
    const files = [
      new File([bytes], 'first.png', { type: 'image/png', lastModified: 1700000000001 }),
      new File([bytes], 'renamed-copy.png', { type: 'image/png', lastModified: 1700000000002 }),
    ];
    render(
      <PhotoUploadModal
        open={true}
        defaultCategory="Front"
        onClose={vi.fn()}
        onUploadBatch={vi.fn(async () => {})}
      />
    );
    const galleryInput = document.querySelector('input[type="file"][multiple]') as HTMLInputElement;
    fireEvent.change(galleryInput, { target: { files } });
    await waitFor(() => {
      expect(screen.getByText(/Duplicate copy already in your upload queue/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Upload Photo/i })).toBeDisabled();
  });

  it('shows a recoverable validation error when a recognized signature cannot be decoded', async () => {
    vi.stubGlobal(
      'Image',
      class BrokenImage {
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        naturalWidth = 0;
        naturalHeight = 0;
        set src(_value: string) {
          queueMicrotask(() => this.onerror?.());
        }
      }
    );
    render(
      <PhotoUploadModal
        open={true}
        defaultCategory="Front"
        onClose={vi.fn()}
        onUploadBatch={vi.fn(async () => {})}
      />
    );
    const malformedImage = new File([
      new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    ], 'broken.png', { type: 'image/png' });
    const galleryInput = document.querySelector('input[type="file"][multiple]') as HTMLInputElement;
    fireEvent.change(galleryInput, { target: { files: [malformedImage] } });
    await waitFor(() => {
      expect(screen.getByText(/could not be decoded as an image/i)).toBeInTheDocument();
    });
  });

  it('provides camera capture + multi-select gallery inputs and recovers gracefully from interrupted uploads', async () => {
    const galleryInput = () =>
      document.querySelector('input[type="file"][multiple]') as HTMLInputElement;
    const cameraInput = () =>
      document.querySelector('input[type="file"][capture="environment"]') as HTMLInputElement;

    const png1 = new File(
      [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1])],
      'photo1.png',
      { type: 'image/png', lastModified: 1700000000001 }
    );
    const png2 = new File(
      [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 2])],
      'photo2.png',
      { type: 'image/png', lastModified: 1700000000002 }
    );

    let callCount = 0;
    const onUploadSingle = vi.fn(async () => {
      callCount += 1;
      if (callCount === 2) {
        throw new Error('Network connection lost');
      }
    });
    const onClose = vi.fn();

    render(
      <PhotoUploadModal
        open={true}
        defaultCategory="Front"
        onClose={onClose}
        onUploadSingle={onUploadSingle}
        onUploadBatch={vi.fn(async () => {})}
      />
    );

    expect(galleryInput()).toBeTruthy();
    expect(cameraInput()).toBeTruthy();
    expect(screen.getByRole('button', { name: /Take Photo/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Choose from Gallery/i })).toBeInTheDocument();

    fireEvent.change(galleryInput(), { target: { files: [png1, png2] } });

    await waitFor(() => {
      expect(screen.getAllByLabelText(/Photo Date/i)).toHaveLength(2);
    });

    const dateInputs = screen.getAllByLabelText(/Photo Date/i);
    fireEvent.change(dateInputs[0], { target: { value: '2026-10-01' } });
    fireEvent.change(dateInputs[1], { target: { value: '2026-10-02' } });

    const uploadTwoBtn = screen.getByRole('button', { name: /Upload 2 Photos/i });
    await waitFor(() => {
      expect(uploadTwoBtn).not.toBeDisabled();
    });
    fireEvent.click(uploadTwoBtn);

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Retry Remaining \(1\)/i })
      ).toBeInTheDocument();
    });

    expect(screen.getByText('Network connection lost')).toBeInTheDocument();
    expect(onUploadSingle).toHaveBeenCalledTimes(2);
    expect(onClose).not.toHaveBeenCalled();

    // Retry only uploads the remaining photo
    fireEvent.click(screen.getByRole('button', { name: /Retry Remaining \(1\)/i }));

    await waitFor(() => {
      expect(onUploadSingle).toHaveBeenCalledTimes(3);
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});
