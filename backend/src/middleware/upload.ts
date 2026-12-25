import multer from 'multer';
import { BadRequestError } from '../utils/appError';

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const imageUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
    files: 1,
  },
  fileFilter(_req, file, callback) {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
      callback(
        new BadRequestError(
          'Only JPEG, PNG, and WebP images are allowed',
          undefined,
          'INVALID_FILE_TYPE'
        )
      );
      return;
    }
    callback(null, true);
  },
});

/**
 * Verifies file magic bytes to reject spoofed non-image uploads.
 */
export function detectImageExtension(buffer: Buffer, mimetype: string): 'jpg' | 'png' | 'webp' {
  if (buffer.length < 12) {
    throw new BadRequestError('Uploaded file is empty or corrupted', undefined, 'INVALID_IMAGE_FILE');
  }

  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  const isWebp =
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if (mimetype === 'image/jpeg' && isJpeg) return 'jpg';
  if (mimetype === 'image/png' && isPng) return 'png';
  if (mimetype === 'image/webp' && isWebp) return 'webp';

  throw new BadRequestError(
    'File content does not match a valid JPEG, PNG, or WebP image',
    undefined,
    'INVALID_IMAGE_FILE'
  );
}
