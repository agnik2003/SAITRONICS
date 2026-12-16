import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env';
import { detectImageExtension } from '../middleware/upload';

export interface UploadedImageResult {
  url: string;
  publicId: string;
  format: string;
  bytes: number;
  mode: 'cloudinary' | 'mock-local';
}

export const LOCAL_UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

/**
 * Uploads a validated image buffer to Cloudinary when configured, or falls
 * back to a clearly marked local mock upload store for dev/testing.
 */
export async function uploadProductImage(file: Express.Multer.File): Promise<UploadedImageResult> {
  const ext = detectImageExtension(file.buffer, file.mimetype);

  if (env.integrations.cloudinaryConfigured) {
    cloudinary.config({
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      api_secret: env.CLOUDINARY_API_SECRET,
      secure: true,
    });

    const uploaded = await new Promise<{ secure_url: string; public_id: string; format: string; bytes: number }>(
      (resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: 'saitronics/products',
            resource_type: 'image',
          },
          (error, result) => {
            if (error || !result) {
              reject(error || new Error('Cloudinary upload failed'));
              return;
            }
            resolve({
              secure_url: result.secure_url,
              public_id: result.public_id,
              format: result.format,
              bytes: result.bytes,
            });
          }
        );
        stream.end(file.buffer);
      }
    );

    return {
      url: uploaded.secure_url,
      publicId: uploaded.public_id,
      format: uploaded.format,
      bytes: uploaded.bytes,
      mode: 'cloudinary',
    };
  }

  await fs.mkdir(LOCAL_UPLOADS_DIR, { recursive: true });
  const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
  const fullPath = path.join(LOCAL_UPLOADS_DIR, filename);
  await fs.writeFile(fullPath, file.buffer);

  if (env.NODE_ENV !== 'test') {
    console.warn(
      `[TEST UPLOAD] Cloudinary credentials not configured. Stored image locally at /uploads/${filename}`
    );
  }

  return {
    url: `/uploads/${filename}`,
    publicId: filename,
    format: ext,
    bytes: file.size,
    mode: 'mock-local',
  };
}
