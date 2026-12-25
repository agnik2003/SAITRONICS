import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const TINY_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
  0x44, 0xae, 0x42, 0x60, 0x82,
]);

async function run() {
  process.env.NODE_ENV = 'test';
  process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/saitronics_test';
  process.env.JWT_SECRET =
    process.env.JWT_SECRET || 'test-jwt-secret-must-be-at-least-32-chars-long';
  process.env.CLOUDINARY_CLOUD_NAME = '';
  process.env.CLOUDINARY_API_KEY = '';
  process.env.CLOUDINARY_API_SECRET = '';

  const {
    deleteUploadedMedia,
    ensureUploadDirectories,
    listUploadedMedia,
    LOCAL_UPLOADS_DIR,
    moveUploadedMedia,
    normalizeUploadFolder,
    resolveLocalUploadPath,
    sanitizeFilenamePrefix,
    UPLOAD_FOLDERS,
    uploadProductImage,
  } = await import('../services/upload.service');

  const tempPublicIds: string[] = [];

  try {
    // 1. Folder taxonomy includes 'banners' and creates uploads/banners directory
    assert.ok(UPLOAD_FOLDERS.includes('banners'));
    assert.equal(normalizeUploadFolder('banners'), 'banners');
    assert.equal(normalizeUploadFolder('BANNER_UNKNOWN'), 'general');

    await ensureUploadDirectories();
    const bannersStat = await fs.stat(path.join(LOCAL_UPLOADS_DIR, 'banners'));
    assert.equal(bannersStat.isDirectory(), true);

    // 2. Clean readable filename prefixing
    assert.equal(sanitizeFilenamePrefix('Summer Sale 2026!.png'), 'summer-sale-2026');
    assert.equal(sanitizeFilenamePrefix('../../../etc/passwd.png'), 'passwd');

    // 3. Strict path traversal rejection
    assert.throws(() => resolveLocalUploadPath('../package.json'));
    assert.throws(() => resolveLocalUploadPath('/uploads/banners/../../secret.png'));
    assert.throws(() => resolveLocalUploadPath('banners/\0evil.png'));
    const safeResolved = resolveLocalUploadPath('/uploads/banners/campaign-123.png');
    assert.equal(safeResolved.publicId, 'banners/campaign-123.png');
    assert.equal(safeResolved.url, '/uploads/banners/campaign-123.png');

    // 4. Upload to 'banners' lands cleanly under uploads/banners/ with slug prefix
    const fakeFile = {
      fieldname: 'image',
      originalname: 'Diwali Promo Banner.png',
      encoding: '7bit',
      mimetype: 'image/png',
      size: TINY_PNG.length,
      buffer: TINY_PNG,
    } as Express.Multer.File;

    const uploadedBanner = await uploadProductImage(fakeFile, 'banners');
    tempPublicIds.push(uploadedBanner.publicId);
    assert.equal(uploadedBanner.folder, 'banners');
    assert.match(uploadedBanner.publicId, /^banners\/diwali-promo-banner-\d+-[a-f0-9]+\.png$/);
    assert.equal(uploadedBanner.url, `/uploads/${uploadedBanner.publicId}`);

    const listedBanners = await listUploadedMedia('banners');
    assert.ok(listedBanners.some((item) => item.publicId === uploadedBanner.publicId));

    // 5. Upload to 'general' then move cleanly to 'banners'
    const uploadedGeneral = await uploadProductImage(
      { ...fakeFile, originalname: 'loose-hero-banner.png' },
      'general'
    );
    tempPublicIds.push(uploadedGeneral.publicId);
    assert.equal(uploadedGeneral.folder, 'general');

    const moved = await moveUploadedMedia(uploadedGeneral.publicId, 'banners');
    const idx = tempPublicIds.indexOf(uploadedGeneral.publicId);
    if (idx !== -1) tempPublicIds[idx] = moved.publicId;

    assert.equal(moved.folder, 'banners');
    assert.match(moved.publicId, /^banners\/loose-hero-banner-\d+-[a-f0-9]+\.png$/);

    // 6. Delete temporary uploaded banner file cleanly
    const deletedRes = await deleteUploadedMedia(uploadedBanner.publicId);
    assert.equal(deletedRes.publicId, uploadedBanner.publicId);
    const delIdx = tempPublicIds.indexOf(uploadedBanner.publicId);
    if (delIdx !== -1) tempPublicIds.splice(delIdx, 1);

    const afterDelete = await listUploadedMedia('banners');
    assert.equal(
      afterDelete.some((item) => item.publicId === uploadedBanner.publicId),
      false
    );

    console.log('All uploadMedia unit assertions passed!');
  } finally {
    for (const id of tempPublicIds) {
      await deleteUploadedMedia(id, { force: true }).catch(() => {});
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
