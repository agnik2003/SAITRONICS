import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import mongoose from 'mongoose';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env';
import { detectImageExtension } from '../middleware/upload';
import { Brand } from '../models/Brand';
import { Category } from '../models/Category';
import { Product } from '../models/Product';
import { SiteContent } from '../models/SiteContent';
import { StoreSettings } from '../models/StoreSettings';
import { broadcastRealtimeEvent } from '../realtime/wsServer';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/appError';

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
  inUse: boolean;
  usedBy: string[];
}

export const UPLOAD_FOLDERS = [
  'banners',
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

/**
 * Produces a short, filesystem-safe slug prefix from an uploaded image's original name
 * so banner and product files remain recognizable inside `uploads/<folder>/`.
 */
export function sanitizeFilenamePrefix(originalName?: string): string {
  if (!originalName) return '';
  const baseName = path.parse(originalName).name;
  return baseName
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

/**
 * Normalizes a local upload URL or publicId and guards strictly against path traversal.
 */
export function resolveLocalUploadPath(rawIdentifier: string): {
  publicId: string;
  url: string;
  fullPath: string;
} {
  if (!rawIdentifier || typeof rawIdentifier !== 'string' || rawIdentifier.includes('\0')) {
    throw new BadRequestError('Invalid upload file identifier', undefined, 'INVALID_FILE_PATH');
  }

  let cleaned = rawIdentifier.trim().replace(/\\/g, '/');
  try {
    cleaned = decodeURIComponent(cleaned);
  } catch {
    // Keep literal string if percent-decoding fails
  }

  cleaned = cleaned.replace(/^https?:\/\/[^/]+/i, '');
  cleaned = cleaned.replace(/^\/?uploads\//i, '').replace(/^\/+/, '');

  const segments = cleaned.split('/').filter(Boolean);
  if (
    segments.length === 0 ||
    segments.some((seg) => seg === '.' || seg === '..' || seg.includes('..'))
  ) {
    throw new BadRequestError('Invalid upload file path', undefined, 'INVALID_FILE_PATH');
  }

  const normalizedPublicId = segments.join('/');
  const resolved = path.resolve(LOCAL_UPLOADS_DIR, ...segments);
  const rootWithSep = LOCAL_UPLOADS_DIR.endsWith(path.sep)
    ? LOCAL_UPLOADS_DIR
    : `${LOCAL_UPLOADS_DIR}${path.sep}`;

  if (!resolved.startsWith(rootWithSep)) {
    throw new BadRequestError('Invalid upload file path', undefined, 'INVALID_FILE_PATH');
  }

  return {
    publicId: normalizedPublicId,
    url: `/uploads/${normalizedPublicId}`,
    fullPath: resolved,
  };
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

function normalizeUploadUrlKey(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const stripped = trimmed.replace(/^https?:\/\/[^/]+/i, '');
  if (!stripped.startsWith('/uploads/')) return null;
  return stripped.split('?')[0].split('#')[0];
}

/**
 * Collects live URL references across CMS, Catalog, Categories, Brands & Settings
 * so the Admin Portal can distinguish active assets from unused uploads.
 */
export async function collectMediaReferenceMap(): Promise<Map<string, string[]>> {
  const refMap = new Map<string, string[]>();
  if (mongoose.connection.readyState !== 1) {
    return refMap;
  }

  const addRef = (rawUrl: string | undefined | null, label: string) => {
    const key = normalizeUploadUrlKey(rawUrl);
    if (!key) return;
    const list = refMap.get(key) || [];
    if (!list.includes(label)) {
      list.push(label);
      refMap.set(key, list);
    }
  };

  const [siteContent, products, categories, brands, settings] = await Promise.all([
    SiteContent.findOne({ singletonKey: 'site_content' })
      .select('topBanner.image heroSlides featuredCollections')
      .lean(),
    Product.find({})
      .select('name images.url colorVariants.images.url')
      .lean(),
    Category.find({}).select('name image').lean(),
    Brand.find({}).select('name logo').lean(),
    StoreSettings.findOne({}).select('logoUrl').lean(),
  ]);

  if (siteContent) {
    addRef(siteContent.topBanner?.image, 'Top Campaign Banner');
    for (const slide of siteContent.heroSlides || []) {
      addRef(slide.image, `Hero Slide: ${slide.title || slide.brand || slide.id}`);
    }
    for (const col of siteContent.featuredCollections || []) {
      addRef(col.image, `Collection: ${col.title || col.key || col.id}`);
    }
  }

  for (const prod of products) {
    const label = `Product: ${prod.name}`;
    for (const img of prod.images || []) {
      addRef(img?.url, label);
    }
    for (const cv of prod.colorVariants || []) {
      for (const img of cv?.images || []) {
        addRef(img?.url, label);
      }
    }
  }

  for (const cat of categories) {
    addRef(cat.image, `Category: ${cat.name}`);
  }

  for (const brand of brands) {
    addRef(brand.logo, `Brand: ${brand.name}`);
  }

  if (settings) {
    addRef(settings.logoUrl, 'Showroom Logo');
  }

  return refMap;
}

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
  const prefix = sanitizeFilenamePrefix(file.originalname);
  const filename = `${prefix ? `${prefix}-` : ''}${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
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

/** Lists locally stored uploaded images across `uploads/` subfolders (newest first) with usage metadata. */
export async function listUploadedMedia(rawFolder?: unknown): Promise<UploadedMediaFile[]> {
  await ensureUploadDirectories();
  const cleanedRaw = typeof rawFolder === 'string' ? rawFolder.trim().toLowerCase() : '';
  const filterFolder =
    cleanedRaw && cleanedRaw !== 'all'
      ? cleanedRaw === 'root'
        ? 'root'
        : normalizeUploadFolder(cleanedRaw)
      : null;

  const [refMap] = await Promise.all([collectMediaReferenceMap()]);
  const files: UploadedMediaFile[] = [];

  const pushFile = (
    filename: string,
    topFolder: string,
    relPublicId: string,
    bytes: number,
    updatedAt: string
  ) => {
    const url = `/uploads/${relPublicId}`;
    const usedBy = refMap.get(url) || [];
    files.push({
      filename,
      folder: topFolder || 'root',
      publicId: relPublicId,
      url,
      bytes,
      updatedAt,
      inUse: usedBy.length > 0,
      usedBy,
    });
  };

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
      pushFile(entry.name, topFolder, rel, stat.size, stat.mtime.toISOString());
    }
  };

  if (filterFolder === 'root') {
    const rootEntries = await fs.readdir(LOCAL_UPLOADS_DIR, { withFileTypes: true }).catch(() => []);
    for (const entry of rootEntries) {
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!IMAGE_EXTENSIONS.has(ext)) continue;
      const stat = await fs.stat(path.join(LOCAL_UPLOADS_DIR, entry.name)).catch(() => null);
      if (!stat) continue;
      pushFile(entry.name, 'root', entry.name, stat.size, stat.mtime.toISOString());
    }
  } else if (filterFolder) {
    await scanDir(path.join(LOCAL_UPLOADS_DIR, filterFolder), filterFolder, filterFolder);
  } else {
    const rootEntries = await fs.readdir(LOCAL_UPLOADS_DIR, { withFileTypes: true }).catch(() => []);
    for (const entry of rootEntries) {
      if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (!IMAGE_EXTENSIONS.has(ext)) continue;
        const stat = await fs.stat(path.join(LOCAL_UPLOADS_DIR, entry.name)).catch(() => null);
        if (!stat) continue;
        pushFile(entry.name, 'root', entry.name, stat.size, stat.mtime.toISOString());
      } else if (entry.isDirectory()) {
        await scanDir(path.join(LOCAL_UPLOADS_DIR, entry.name), entry.name, entry.name);
      }
    }
  }

  return files.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

async function replaceUrlReferencesAcrossDb(oldUrl: string, newUrl: string): Promise<boolean> {
  if (mongoose.connection.readyState !== 1 || oldUrl === newUrl) {
    return false;
  }

  let cmsUpdated = false;
  let productsUpdated = false;

  const cmsDoc = await SiteContent.findOne({ singletonKey: 'site_content' });
  if (cmsDoc) {
    let dirty = false;
    if (normalizeUploadUrlKey(cmsDoc.topBanner?.image) === oldUrl) {
      cmsDoc.set('topBanner.image', newUrl);
      cmsDoc.markModified('topBanner');
      dirty = true;
    }
    for (const slide of cmsDoc.heroSlides || []) {
      if (normalizeUploadUrlKey(slide.image) === oldUrl) {
        slide.image = newUrl;
        dirty = true;
      }
    }
    for (const col of cmsDoc.featuredCollections || []) {
      if (normalizeUploadUrlKey(col.image) === oldUrl) {
        col.image = newUrl;
        dirty = true;
      }
    }
    if (dirty) {
      cmsDoc.markModified('heroSlides');
      cmsDoc.markModified('featuredCollections');
      await cmsDoc.save();
      cmsUpdated = true;
    }
  }

  const products = await Product.find({
    $or: [{ 'images.url': oldUrl }, { 'colorVariants.images.url': oldUrl }],
  });
  for (const prod of products) {
    let dirty = false;
    for (const img of prod.images || []) {
      if (normalizeUploadUrlKey(img.url) === oldUrl) {
        img.url = newUrl;
        dirty = true;
      }
    }
    for (const cv of prod.colorVariants || []) {
      for (const img of cv.images || []) {
        if (normalizeUploadUrlKey(img.url) === oldUrl) {
          img.url = newUrl;
          dirty = true;
        }
      }
    }
    if (dirty) {
      await prod.save();
      productsUpdated = true;
    }
  }

  const catRes = await Category.updateMany({ image: oldUrl }, { $set: { image: newUrl } });
  const brandRes = await Brand.updateMany({ logo: oldUrl }, { $set: { logo: newUrl } });
  const categoriesUpdated = catRes.modifiedCount > 0;
  const brandsUpdated = brandRes.modifiedCount > 0;

  if (cmsUpdated) {
    broadcastRealtimeEvent({ domain: 'cms', action: 'content_updated', scope: 'public' });
  }
  if (productsUpdated) {
    broadcastRealtimeEvent({ domain: 'products', action: 'updated', scope: 'public' });
  }
  if (categoriesUpdated) {
    broadcastRealtimeEvent({ domain: 'categories', action: 'updated', scope: 'public' });
  }
  if (brandsUpdated) {
    broadcastRealtimeEvent({ domain: 'brands', action: 'updated', scope: 'public' });
  }

  return cmsUpdated || productsUpdated || categoriesUpdated || brandsUpdated;
}

/**
 * Deletes an uploaded image safely from disk (or Cloudinary when configured),
 * blocking accidental deletion if the asset is currently active on the storefront unless `force` is set.
 */
export async function deleteUploadedMedia(
  rawIdentifier: string,
  options?: { force?: boolean }
): Promise<{ publicId: string; url: string; clearedActiveBanner: boolean }> {
  if (
    env.integrations.cloudinaryConfigured &&
    !rawIdentifier.trim().startsWith('/uploads/') &&
    rawIdentifier.startsWith('saitronics/')
  ) {
    await cloudinary.uploader.destroy(rawIdentifier.trim(), { resource_type: 'image' });
    return { publicId: rawIdentifier.trim(), url: rawIdentifier.trim(), clearedActiveBanner: false };
  }

  const { publicId, url, fullPath } = resolveLocalUploadPath(rawIdentifier);

  const stat = await fs.stat(fullPath).catch(() => null);
  if (!stat || !stat.isFile()) {
    throw new NotFoundError('Uploaded image file not found', 'UPLOAD_FILE_NOT_FOUND');
  }

  const refMap = await collectMediaReferenceMap();
  const usedBy = refMap.get(url) || [];
  if (usedBy.length > 0 && !options?.force) {
    throw new ConflictError(
      `Cannot delete "${path.basename(fullPath)}" because it is currently used by: ${usedBy.join(', ')}`,
      'MEDIA_IN_USE'
    );
  }

  await fs.unlink(fullPath);

  let clearedActiveBanner = false;
  if (options?.force && mongoose.connection.readyState === 1) {
    const cmsDoc = await SiteContent.findOne({ singletonKey: 'site_content' });
    if (cmsDoc && normalizeUploadUrlKey(cmsDoc.topBanner?.image) === url) {
      cmsDoc.set('topBanner.image', '');
      cmsDoc.set('topBanner.isEnabled', false);
      cmsDoc.set('sectionsVisibility.topBanner', false);
      cmsDoc.markModified('topBanner');
      cmsDoc.markModified('sectionsVisibility');
      await cmsDoc.save();
      clearedActiveBanner = true;
      broadcastRealtimeEvent({ domain: 'cms', action: 'top_banner_updated', scope: 'public' });
    }
  }

  return { publicId, url, clearedActiveBanner };
}

/**
 * Moves a local uploaded image into an organized `uploads/<targetFolder>/` directory
 * and automatically updates matching URL references across CMS and Catalog records.
 */
export async function moveUploadedMedia(
  rawIdentifier: string,
  rawTargetFolder: unknown
): Promise<{ oldUrl: string; newUrl: string; publicId: string; folder: UploadFolder; updatedReferences: boolean }> {
  await ensureUploadDirectories();
  const { publicId: oldPublicId, url: oldUrl, fullPath: srcPath } = resolveLocalUploadPath(rawIdentifier);
  const targetFolder = normalizeUploadFolder(rawTargetFolder);

  const stat = await fs.stat(srcPath).catch(() => null);
  if (!stat || !stat.isFile()) {
    throw new NotFoundError('Source image file not found', 'UPLOAD_FILE_NOT_FOUND');
  }

  const parsed = path.parse(srcPath);
  let targetFilename = `${parsed.name}${parsed.ext.toLowerCase()}`;
  let destPath = path.join(LOCAL_UPLOADS_DIR, targetFolder, targetFilename);

  if (path.resolve(destPath) === path.resolve(srcPath)) {
    return {
      oldUrl,
      newUrl: oldUrl,
      publicId: oldPublicId,
      folder: targetFolder,
      updatedReferences: false,
    };
  }

  const existingDest = await fs.stat(destPath).catch(() => null);
  if (existingDest) {
    targetFilename = `${parsed.name}-${crypto.randomBytes(2).toString('hex')}${parsed.ext.toLowerCase()}`;
    destPath = path.join(LOCAL_UPLOADS_DIR, targetFolder, targetFilename);
  }

  try {
    await fs.rename(srcPath, destPath);
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'EXDEV') {
      await fs.copyFile(srcPath, destPath);
      await fs.unlink(srcPath);
    } else {
      throw err;
    }
  }

  const newPublicId = `${targetFolder}/${targetFilename}`;
  const newUrl = `/uploads/${newPublicId}`;
  const updatedReferences = await replaceUrlReferencesAcrossDb(oldUrl, newUrl);

  return {
    oldUrl,
    newUrl,
    publicId: newPublicId,
    folder: targetFolder,
    updatedReferences,
  };
}

/**
 * Removes all unreferenced image files inside the specified uploads folder (default: `banners`).
 */
export async function cleanupUnusedMedia(
  rawFolder: unknown = 'banners'
): Promise<{ deletedCount: number; deletedPublicIds: string[]; freedBytes: number }> {
  const files = await listUploadedMedia(rawFolder);
  const unused = files.filter((file) => !file.inUse);

  let deletedCount = 0;
  let freedBytes = 0;
  const deletedPublicIds: string[] = [];

  for (const file of unused) {
    const { fullPath } = resolveLocalUploadPath(file.publicId);
    const unlinked = await fs
      .unlink(fullPath)
      .then(() => true)
      .catch(() => false);
    if (unlinked) {
      deletedCount += 1;
      freedBytes += file.bytes;
      deletedPublicIds.push(file.publicId);
    }
  }

  return { deletedCount, deletedPublicIds, freedBytes };
}
