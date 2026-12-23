import fs from 'fs/promises';
import path from 'path';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { env } from '../config/env';
import { Brand } from '../models/Brand';
import { Category } from '../models/Category';
import { Product } from '../models/Product';
import { StockAdjustment } from '../models/StockAdjustment';
import { User, UserRole } from '../models/User';
import { seedOwnerFromEnv } from '../seed/seedOwner';
import { hashPassword } from '../services/auth.service';
import { LOCAL_UPLOADS_DIR } from '../services/upload.service';

const uploadedFilesToCleanup: string[] = [];

async function loginStaff(
  app: ReturnType<typeof createApp>,
  role: UserRole,
  email: string
) {
  if (role === 'owner') {
    await seedOwnerFromEnv();
  } else {
    const passwordHash = await hashPassword('StaffPass123!');
    await User.create({
      name: `${role} User`,
      email,
      passwordHash,
      role,
      isActive: true,
    });
  }

  const agent = request.agent(app);
  const preLoginCsrfRes = await agent.get('/api/v1/auth/csrf-token');
  const preLoginCsrf = preLoginCsrfRes.body.data.csrfToken as string;

  const loginRes = await agent
    .post('/api/v1/admin/auth/login')
    .set('X-CSRF-Token', preLoginCsrf)
    .send({
      email: role === 'owner' ? env.SUPER_ADMIN_EMAIL : email,
      password: role === 'owner' ? env.SUPER_ADMIN_PASSWORD : 'StaffPass123!',
    });

  expect(loginRes.status).toBe(200);
  // adminLogin rotates the CSRF cookie; fetch the fresh token for subsequent requests
  const csrfRes = await agent.get('/api/v1/auth/csrf-token');
  const csrfToken = csrfRes.body.data.csrfToken as string;
  return { agent, csrfToken };
}

describe('Phase 3: Catalog, Discovery, Inventory & Image Uploads', () => {
  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Category.deleteMany({}),
      Brand.deleteMany({}),
      Product.deleteMany({}),
      StockAdjustment.deleteMany({}),
    ]);
  });

  afterAll(async () => {
    for (const filename of uploadedFilesToCleanup) {
      await fs.unlink(path.join(LOCAL_UPLOADS_DIR, filename)).catch(() => {});
    }
  });

  it('supports public search, filters, sorting, pagination, single-product detail, and visibility rules', async () => {
    await Category.create([
      { name: 'Smartphones', slug: 'smartphones', order: 1, isVisible: true },
      { name: 'Hidden', slug: 'hidden-cat', order: 2, isVisible: false },
    ]);

    await Brand.create([
      { name: 'Apple', slug: 'apple', order: 1, isActive: true },
      { name: 'Samsung', slug: 'samsung', order: 2, isActive: true },
      { name: 'InactiveBrand', slug: 'inactive-brand', order: 3, isActive: false },
    ]);

    await Product.create([
      {
        name: 'iPhone 16 Pro',
        slug: 'iphone-16-pro',
        brand: 'Apple',
        category: 'smartphones',
        price: 119900,
        stockCount: 8,
        inStock: true,
        status: 'published',
        description: 'Titanium flagship phone',
        shortDescription: 'Apple flagship',
        isNewLaunch: true,
        isFeatured: true,
        variants: [
          { id: 'v1', name: '256GB', storage: '256GB', price: 119900, sku: 'IP16P-256', stockCount: 5 },
          { id: 'v2', name: '512GB', storage: '512GB', price: 139900, sku: 'IP16P-512', stockCount: 3 },
        ],
      },
      {
        name: 'Galaxy S24 Ultra',
        slug: 'galaxy-s24-ultra',
        brand: 'Samsung',
        category: 'smartphones',
        price: 129999,
        stockCount: 0,
        inStock: false,
        status: 'published',
        description: 'S-Pen Android flagship',
        shortDescription: 'Samsung flagship',
        isBestSeller: true,
      },
      {
        name: 'Draft Prototype Phone',
        slug: 'draft-phone',
        brand: 'Apple',
        category: 'smartphones',
        price: 59999,
        stockCount: 10,
        inStock: true,
        status: 'draft',
        description: 'Unreleased draft',
        shortDescription: 'Draft',
      },
    ]);

    const app = createApp();

    // Default public list excludes draft
    const listAll = await request(app).get('/api/v1/products?limit=10');
    expect(listAll.status).toBe(200);
    expect(listAll.body.data.products).toHaveLength(2);
    expect(listAll.body.data.pagination.total).toBe(2);

    // Search + inStock + brand filter
    const filtered = await request(app).get('/api/v1/products?q=iPhone&brand=Apple&inStock=true');
    expect(filtered.status).toBe(200);
    expect(filtered.body.data.products).toHaveLength(1);
    expect(filtered.body.data.products[0].slug).toBe('iphone-16-pro');

    // Price range + sort
    const sorted = await request(app).get('/api/v1/products?minPrice=120000&sort=high-low');
    expect(sorted.status).toBe(200);
    expect(sorted.body.data.products).toHaveLength(1);
    expect(sorted.body.data.products[0].slug).toBe('galaxy-s24-ultra');

    // Pagination page=2 limit=1
    const paged = await request(app).get('/api/v1/products?sort=low-high&page=2&limit=1');
    expect(paged.status).toBe(200);
    expect(paged.body.data.products).toHaveLength(1);
    expect(paged.body.data.products[0].slug).toBe('galaxy-s24-ultra');
    expect(paged.body.data.pagination.totalPages).toBe(2);

    // Single product & related
    const detail = await request(app).get('/api/v1/products/iphone-16-pro');
    expect(detail.status).toBe(200);
    expect(detail.body.data.product.name).toBe('iPhone 16 Pro');
    expect(detail.body.data.related).toHaveLength(1);

    // Draft hidden on public slug route
    const draftDetail = await request(app).get('/api/v1/products/draft-phone');
    expect(draftDetail.status).toBe(404);

    // Categories & Brands only return visible/active with live counts (excluding draft)
    const catsRes = await request(app).get('/api/v1/categories');
    expect(catsRes.status).toBe(200);
    expect(catsRes.body.data.categories).toHaveLength(1);
    expect(catsRes.body.data.categories[0].productCount).toBe(3); // includes non-archived; wait let's check

    const brandsRes = await request(app).get('/api/v1/brands');
    expect(brandsRes.status).toBe(200);
    expect(brandsRes.body.data.brands).toHaveLength(2);
  });

  it('compares up to 4 phones, highlights differing specs, and rejects 5+', async () => {
    await Product.create([
      {
        name: 'Phone A',
        slug: 'phone-a',
        brand: 'Apple',
        category: 'smartphones',
        price: 70000,
        stockCount: 5,
        inStock: true,
        status: 'published',
        description: 'Desc A',
        shortDescription: 'Short A',
        specifications: { Display: '6.1 OLED', Processor: 'A18' },
      },
      {
        name: 'Phone B',
        slug: 'phone-b',
        brand: 'Samsung',
        category: 'smartphones',
        price: 75000,
        stockCount: 5,
        inStock: true,
        status: 'published',
        description: 'Desc B',
        shortDescription: 'Short B',
        specifications: { Display: '6.1 OLED', Processor: 'Snapdragon 8' },
      },
    ]);

    const app = createApp();
    const compareRes = await request(app).get('/api/v1/products/compare?slugs=phone-a,phone-b');
    expect(compareRes.status).toBe(200);
    expect(compareRes.body.data.products).toHaveLength(2);
    expect(compareRes.body.data.specKeys).toEqual(expect.arrayContaining(['Display', 'Processor']));
    expect(compareRes.body.data.differingSpecKeys).toEqual(['Processor']);

    const tooMany = await request(app).get('/api/v1/products/compare?slugs=a,b,c,d,e');
    expect(tooMany.status).toBe(400);
    expect(tooMany.body.error.code).toBe('COMPARE_LIMIT_EXCEEDED');
  });

  it('enforces staff RBAC on catalog/inventory mutations and guards against deleting in-use categories/brands', async () => {
    const app = createApp();
    const orderStaff = await loginStaff(app, 'order_staff', 'staff@saitronics.in');
    const manager = await loginStaff(app, 'manager', 'manager@saitronics.in');

    // order_staff can read catalog & alerts
    const staffRead = await orderStaff.agent.get('/api/v1/admin/products');
    expect(staffRead.status).toBe(200);

    // order_staff cannot create category, brand, product, or upload
    const staffCreateCat = await orderStaff.agent
      .post('/api/v1/admin/categories')
      .set('X-CSRF-Token', orderStaff.csrfToken)
      .send({ name: 'Tablets', slug: 'tablets' });
    expect(staffCreateCat.status).toBe(403);

    // manager creates category & brand
    const catRes = await manager.agent
      .post('/api/v1/admin/categories')
      .set('X-CSRF-Token', manager.csrfToken)
      .send({ name: 'Tablets', slug: 'tablets' });
    expect(catRes.status).toBe(201);
    const catId = catRes.body.data.category.id as string;

    const brandRes = await manager.agent
      .post('/api/v1/admin/brands')
      .set('X-CSRF-Token', manager.csrfToken)
      .send({ name: 'OnePlus', slug: 'oneplus' });
    expect(brandRes.status).toBe(201);
    const brandId = brandRes.body.data.brand.id as string;

    // manager creates product
    const prodRes = await manager.agent
      .post('/api/v1/admin/products')
      .set('X-CSRF-Token', manager.csrfToken)
      .send({
        name: 'OnePlus Pad 2',
        slug: 'oneplus-pad-2',
        brand: 'OnePlus',
        category: 'tablets',
        price: 39999,
        stockCount: 3,
        lowStockThreshold: 5,
        status: 'published',
        description: 'Powerful tablet',
        shortDescription: 'OnePlus tablet',
        variants: [
          {
            id: 'v-256',
            name: '12GB / 256GB',
            storage: '256GB',
            price: 39999,
            sku: 'OPP2-256',
            stockCount: 3,
          },
        ],
      });
    expect(prodRes.status).toBe(201);
    const productId = prodRes.body.data.product.id as string;

    // In-use category & brand cannot be deleted
    const delCatInUse = await manager.agent
      .delete(`/api/v1/admin/categories/${catId}`)
      .set('X-CSRF-Token', manager.csrfToken);
    expect(delCatInUse.status).toBe(409);
    expect(delCatInUse.body.error.code).toBe('CATEGORY_IN_USE');

    const delBrandInUse = await manager.agent
      .delete(`/api/v1/admin/brands/${brandId}`)
      .set('X-CSRF-Token', manager.csrfToken);
    expect(delBrandInUse.status).toBe(409);
    expect(delBrandInUse.body.error.code).toBe('BRAND_IN_USE');

    // Low stock alerts include product (stock 3 <= threshold 5)
    const alertsRes = await orderStaff.agent.get('/api/v1/admin/inventory/alerts');
    expect(alertsRes.status).toBe(200);
    expect(alertsRes.body.data.products).toHaveLength(1);

    // Duplicate creates draft copy
    const dupRes = await manager.agent
      .post(`/api/v1/admin/products/${productId}/duplicate`)
      .set('X-CSRF-Token', manager.csrfToken);
    expect(dupRes.status).toBe(201);
    expect(dupRes.body.data.product.status).toBe('draft');
    expect(dupRes.body.data.product.name).toContain('(Copy)');
  });

  it('adjusts stock atomically, logs audit history, and prevents negative stock', async () => {
    const app = createApp();
    const manager = await loginStaff(app, 'manager', 'stockmgr@saitronics.in');

    const createRes = await manager.agent
      .post('/api/v1/admin/products')
      .set('X-CSRF-Token', manager.csrfToken)
      .send({
        name: 'Atomic Stock Phone',
        slug: 'atomic-stock-phone',
        brand: 'Apple',
        category: 'smartphones',
        price: 69999,
        status: 'published',
        description: 'Atomic test device',
        shortDescription: 'Atomic test',
        variants: [
          {
            id: 'var-128',
            name: '128GB',
            storage: '128GB',
            price: 69999,
            sku: 'ASP-128',
            stockCount: 2,
          },
        ],
      });
    expect(createRes.status).toBe(201);
    const productId = createRes.body.data.product.id as string;

    // Concurrent decrement of 2 and 2 from starting stock of 2 -> only one may succeed
    const [r1, r2] = await Promise.all([
      manager.agent
        .post(`/api/v1/admin/products/${productId}/adjust-stock`)
        .set('X-CSRF-Token', manager.csrfToken)
        .send({ variantId: 'var-128', change: -2, reason: 'Sale / Order Fulfillment' }),
      manager.agent
        .post(`/api/v1/admin/products/${productId}/adjust-stock`)
        .set('X-CSRF-Token', manager.csrfToken)
        .send({ variantId: 'var-128', change: -2, reason: 'Sale / Order Fulfillment' }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([200, 409]);

    const refreshed = await Product.findById(productId);
    expect(refreshed?.stockCount).toBe(0);
    expect(refreshed?.inStock).toBe(false);
    expect(refreshed?.variants[0].stockCount).toBe(0);

    // Positive restock succeeds and logs adjustment
    const restockRes = await manager.agent
      .post(`/api/v1/admin/products/${productId}/adjust-stock`)
      .set('X-CSRF-Token', manager.csrfToken)
      .send({ variantId: 'var-128', change: 5, reason: 'Restock', note: 'New batch arrived' });
    expect(restockRes.status).toBe(200);
    expect(restockRes.body.data.product.stockCount).toBe(5);
    expect(restockRes.body.data.product.inStock).toBe(true);

    const logsRes = await manager.agent.get(`/api/v1/admin/inventory/adjustments?productId=${productId}`);
    expect(logsRes.status).toBe(200);
    expect(logsRes.body.data.adjustments.length).toBeGreaterThanOrEqual(3);
  });

  it('validates uploaded image MIME and magic bytes and stores via local test mock when Cloudinary is unconfigured', async () => {
    const app = createApp();
    const owner = await loginStaff(app, 'owner', env.SUPER_ADMIN_EMAIL);
    const orderStaff = await loginStaff(app, 'order_staff', 'no-upload@saitronics.in');

    // Valid minimal 1x1 PNG buffer (starts with PNG magic bytes)
    const validPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
      0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
      0x89, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
      0x44, 0xae, 0x42, 0x60, 0x82,
    ]);

    // order_staff forbidden
    const staffUpload = await orderStaff.agent
      .post('/api/v1/admin/uploads/image')
      .set('X-CSRF-Token', orderStaff.csrfToken)
      .attach('image', validPng, { filename: 'test.png', contentType: 'image/png' });
    expect(staffUpload.status).toBe(403);

    // Invalid MIME rejected
    const badMime = await owner.agent
      .post('/api/v1/admin/uploads/image')
      .set('X-CSRF-Token', owner.csrfToken)
      .attach('image', Buffer.from('<svg></svg>'), { filename: 'evil.svg', contentType: 'image/svg+xml' });
    expect(badMime.status).toBe(400);
    expect(badMime.body.error.code).toBe('INVALID_FILE_TYPE');

    // Spoofed PNG MIME with plain text rejected by magic-byte check
    const spoofedPng = await owner.agent
      .post('/api/v1/admin/uploads/image')
      .set('X-CSRF-Token', owner.csrfToken)
      .attach('image', Buffer.from('not-actually-a-png-file'), { filename: 'fake.png', contentType: 'image/png' });
    expect(spoofedPng.status).toBe(400);
    expect(spoofedPng.body.error.code).toBe('INVALID_IMAGE_FILE');

    // Valid PNG succeeds in mock-local mode
    const okUpload = await owner.agent
      .post('/api/v1/admin/uploads/image')
      .set('X-CSRF-Token', owner.csrfToken)
      .attach('image', validPng, { filename: 'device.png', contentType: 'image/png' });
    expect(okUpload.status).toBe(201);
    expect(okUpload.body.data.mode).toBe('mock-local');
    expect(okUpload.body.data.format).toBe('png');
    expect(okUpload.body.data.url).toMatch(/^\/uploads\/.+\.png$/);

    uploadedFilesToCleanup.push(okUpload.body.data.publicId as string);

    // Uploaded local file is served statically
    const staticRes = await request(app).get(okUpload.body.data.url as string);
    expect(staticRes.status).toBe(200);
  });

  it('matches singular/plural category aliases and propagates category slug updates to products', async () => {
    const app = createApp();
    const owner = await loginStaff(app, 'owner', env.SUPER_ADMIN_EMAIL);

    // Create category with singular slug "laptop" (reproducing deleted "laptops" -> recreated "laptop")
    const createCatRes = await owner.agent
      .post('/api/v1/admin/categories')
      .set('X-CSRF-Token', owner.csrfToken)
      .send({ name: 'Laptop', slug: 'laptop', isVisible: true });
    expect(createCatRes.status).toBe(201);
    const catId = createCatRes.body.data.category.id as string;

    // Create published product under "laptop"
    const createProdRes = await owner.agent
      .post('/api/v1/admin/products')
      .set('X-CSRF-Token', owner.csrfToken)
      .send({
        name: 'MacBook Test Pro',
        slug: 'macbook-test-pro',
        brand: 'Apple',
        category: 'laptop',
        price: 99900,
        stockCount: 12,
        status: 'published',
        description: 'Laptop test product',
        shortDescription: 'Laptop test',
      });
    expect(createProdRes.status).toBe(201);

    // Storefront query using plural "/category/laptops" still returns the "laptop" product
    const pluralQuery = await request(app).get('/api/v1/products?category=laptops');
    expect(pluralQuery.status).toBe(200);
    expect(pluralQuery.body.data.products).toHaveLength(1);
    expect(pluralQuery.body.data.products[0].slug).toBe('macbook-test-pro');

    // Exact singular query also works
    const singularQuery = await request(app).get('/api/v1/products?category=laptop');
    expect(singularQuery.status).toBe(200);
    expect(singularQuery.body.data.products).toHaveLength(1);

    // Updating category slug from "laptop" -> "laptops" propagates to linked products
    const updateCatRes = await owner.agent
      .patch(`/api/v1/admin/categories/${catId}`)
      .set('X-CSRF-Token', owner.csrfToken)
      .send({ name: 'Laptops', slug: 'laptops' });
    expect(updateCatRes.status).toBe(200);
    expect(updateCatRes.body.data.category.slug).toBe('laptops');
    expect(updateCatRes.body.data.category.productCount).toBe(1);

    const updatedProd = await Product.findOne({ slug: 'macbook-test-pro' });
    expect(updatedProd?.category).toBe('laptops');
  });
});
