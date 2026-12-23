import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env';
import { detectImageExtension } from '../middleware/upload';

export interface UploadedImageResult {
  url: string;
  publicId: string;
  folder: UploadFolder;
  format: string;
  bytes: number;
  mode: 'cloudinary' | 'mock-local';
}

export interface UploadedMediaFile {
  filename: string;
  folder: string;
  publicId: string;
  url: string;
  bytes: number;
  updatedAt: string;
}

export const UPLOAD_FOLDERS = [
  'products',
  'hero',
  'collections',
  'categories',
  'brands',
  'general',
] as const;

export type UploadFolder = (typeof UPLOAD_FOLDERS)[number];

/** Dedicated root-level uploads directory shared across all Admin Portal media uploads. */
export const LOCAL_UPLOADS_DIR = path.resolve(__dirname, '../../../uploads');
export const LEGACY_BACKEND_UPLOADS_DIR = path.resolve(__dirname, '../../uploads');

const UPLOAD_FOLDER_SET = new Set<string>(UPLOAD_FOLDERS);
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg']);

export function normalizeUploadFolder(rawFolder?: unknown): UploadFolder {
  const cleaned = typeof rawFolder === 'string' ? rawFolder.trim().toLowerCase() : '';
  return UPLOAD_FOLDER_SET.has(cleaned) ? (cleaned as UploadFolder) : 'general';
}

/** Ensures the root uploads directory and its organized subfolders exist on disk. */
export async function ensureUploadDirectories(): Promise<void> {
  await fs.mkdir(LOCAL_UPLOADS_DIR, { recursive: true });
  await Promise.all(
    UPLOAD_FOLDERS.map((sub) =>
      fs.mkdir(path.join(LOCAL_UPLOADS_DIR, sub), { recursive: true })
    )
  );
}

void ensureUploadDirectories().catch(() => {});

/**
 * Uploads a validated image buffer to Cloudinary when configured, or stores it
 * inside the dedicated project-root `uploads/<folder>/` directory.
 */
export async function uploadProductImage(
  file: Express.Multer.File,
  rawFolder?: unknown
): Promise<UploadedImageResult> {
  const ext = detectImageExtension(file.buffer, file.mimetype);
  const folder = normalizeUploadFolder(rawFolder);

  if (env.integrations.cloudinaryConfigured) {
    cloudinary.config({
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      api_secret: env.CLOUDINARY_API_SECRET,
      secure: true,
    });

    const uploaded = await new Promise<{
      secure_url: string;
      public_id: string;
      format: string;
      bytes: number;
    }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: `saitronics/${folder}`,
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
    });

    return {
      url: uploaded.secure_url,
      publicId: uploaded.public_id,
      folder,
      format: uploaded.format,
      bytes: uploaded.bytes,
      mode: 'cloudinary',
    };
  }

  await ensureUploadDirectories();
  const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
  const fullPath = path.join(LOCAL_UPLOADS_DIR, folder, filename);
  await fs.writeFile(fullPath, file.buffer);

  const relativePublicId = `${folder}/${filename}`;
  return {
    url: `/uploads/${relativePublicId}`,
    publicId: relativePublicId,
    folder,
    format: ext,
    bytes: file.size,
    mode: 'mock-local',
  };
}

/** Lists locally stored uploaded images across `uploads/` subfolders (newest first). */
export async function listUploadedMedia(rawFolder?: unknown): Promise<UploadedMediaFile[]> {
  await ensureUploadDirectories();
  const filterFolder =
    typeof rawFolder === 'string' && rawFolder.trim() ? normalizeUploadFolder(rawFolder) : null;

  const files: UploadedMediaFile[] = [];

  const scanDir = async (dirPath: string, relativeFolder: string, topFolder: string) => {
    const entries = await fs.readdir(dirPath, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      const fullEntryPath = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        const nextRel = relativeFolder ? `${relativeFolder}/${entry.name}` : entry.name;
        await scanDir(fullEntryPath, nextRel, topFolder || entry.name);
        continue;
      }
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!IMAGE_EXTENSIONS.has(ext)) continue;
      const stat = await fs.stat(fullEntryPath).catch(() => null);
      if (!stat) continue;
      const rel = relativeFolder ? `${relativeFolder}/${entry.name}` : entry.name;
      files.push({
        filename: entry.name,
        folder: topFolder || 'root',
        publicId: rel,
        url: `/uploads/${rel}`,
        bytes: stat.size,
        updatedAt: stat.mtime.toISOString(),
      });
    }
  };

  if (filterFolder) {
    await scanDir(path.join(LOCAL_UPLOADS_DIR, filterFolder), filterFolder, filterFolder);
  } else {
    const rootEntries = await fs.readdir(LOCAL_UPLOADS_DIR, { withFileTypes: true }).catch(() => []);
    for (const entry of rootEntries) {
      if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (!IMAGE_EXTENSIONS.has(ext)) continue;
        const stat = await fs.stat(path.join(LOCAL_UPLOADS_DIR, entry.name)).catch(() => null);
        if (!stat) continue;
        files.push({
          filename: entry.name,
          folder: 'root',
          publicId: entry.name,
          url: `/uploads/${entry.name}`,
          bytes: stat.size,
          updatedAt: stat.mtime.toISOString(),
        });
      } else if (entry.isDirectory()) {
        await scanDir(path.join(LOCAL_UPLOADS_DIR, entry.name), entry.name, entry.name);
      }
    }
  }

  return files.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
