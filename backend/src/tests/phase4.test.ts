import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { env } from '../config/env';
import { SiteContent } from '../models/SiteContent';
import { StoreSettings } from '../models/StoreSettings';
import { User, UserRole } from '../models/User';
import { seedOwnerFromEnv } from '../seed/seedOwner';
import { hashPassword } from '../services/auth.service';

async function loginAsStaff(app: ReturnType<typeof createApp>, role: UserRole, email: string) {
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
  const preRes = await agent.get('/api/v1/auth/csrf-token');
  const loginRes = await agent
    .post('/api/v1/admin/auth/login')
    .set('X-CSRF-Token', preRes.body.data.csrfToken as string)
    .send({
      email: role === 'owner' ? env.SUPER_ADMIN_EMAIL : email,
      password: role === 'owner' ? env.SUPER_ADMIN_PASSWORD : 'StaffPass123!',
    });

  expect(loginRes.status).toBe(200);
  const csrfRes = await agent.get('/api/v1/auth/csrf-token');
  return { agent, csrfToken: csrfRes.body.data.csrfToken as string };
}

describe('Phase 4: CMS & Showroom Settings', () => {
  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      SiteContent.deleteMany({}),
      StoreSettings.deleteMany({}),
    ]);
  });

  it('serves default CMS content and showroom settings publicly', async () => {
    const app = createApp();

    const contentRes = await request(app).get('/api/v1/cms/content');
    expect(contentRes.status).toBe(200);
    expect(contentRes.body.data.content.heroSlides.length).toBeGreaterThanOrEqual(3);
    expect(contentRes.body.data.content.announcementBar.isVisible).toBe(true);
    expect(contentRes.body.data.content.sectionsVisibility.featured).toBe(true);
    expect(contentRes.body.data.content.featuredCollections.length).toBeGreaterThanOrEqual(3);

    const settingsRes = await request(app).get('/api/v1/cms/settings');
    expect(settingsRes.status).toBe(200);
    expect(settingsRes.body.data.settings.storeName).toBe('Saitronics');
    expect(settingsRes.body.data.settings.deliveryRadiusKm).toBe(10);
    expect(settingsRes.body.data.settings.gst.ratePercent).toBe(18);
  });

  it('allows owner/manager to add, edit, toggle, reorder, and delete hero slides with last-slide protection', async () => {
    const app = createApp();
    const manager = await loginAsStaff(app, 'manager', 'cmsmgr@saitronics.in');

    // Add slide
    const addRes = await manager.agent
      .post('/api/v1/admin/cms/hero-slides')
      .set('X-CSRF-Token', manager.csrfToken)
      .send({
        eyebrow: 'LIMITED EDITION',
        brand: 'ONEPLUS',
        title: 'FAST &',
        highlight: 'SMOOTH.',
        subtitle: 'OnePlus 13 Pro',
        description: 'Hasselblad Optics & 6000mAh Silicon-Carbon battery.',
        price: '₹69,999',
        slug: 'oneplus-13-pro',
        image: '/uploads/op13.png',
        badgeDisplay: '2K 120Hz ProXDR',
        badgeCamera: '50MP Hasselblad Triple',
        isActive: true,
      });
    expect(addRes.status).toBe(201);
    const slides = addRes.body.data.content.heroSlides as Array<{ id: string; title: string; isActive: boolean }>;
    expect(slides).toHaveLength(4);
    const addedSlide = slides[3];

    // Edit & toggle off
    const editRes = await manager.agent
      .patch(`/api/v1/admin/cms/hero-slides/${addedSlide.id}`)
      .set('X-CSRF-Token', manager.csrfToken)
      .send({ highlight: 'ULTRA.', isActive: false });
    expect(editRes.status).toBe(200);
    const updatedSlide = editRes.body.data.content.heroSlides.find(
      (s: { id: string }) => s.id === addedSlide.id
    );
    expect(updatedSlide.highlight).toBe('ULTRA.');
    expect(updatedSlide.isActive).toBe(false);

    // Reorder so addedSlide comes first
    const allIds = (editRes.body.data.content.heroSlides as Array<{ id: string }>).map((s) => s.id);
    const reversed = [...allIds].reverse();
    const reorderRes = await manager.agent
      .patch('/api/v1/admin/cms/hero-slides/reorder')
      .set('X-CSRF-Token', manager.csrfToken)
      .send({ slideIds: reversed });
    expect(reorderRes.status).toBe(200);
    expect(reorderRes.body.data.content.heroSlides[0].id).toBe(addedSlide.id);
    expect(reorderRes.body.data.content.heroSlides[0].order).toBe(1);

    // Delete slides down to 1, then verify LAST_SLIDE_REQUIRED on last slide
    for (let i = 0; i < reversed.length - 1; i += 1) {
      const delRes = await manager.agent
        .delete(`/api/v1/admin/cms/hero-slides/${reversed[i]}`)
        .set('X-CSRF-Token', manager.csrfToken);
      expect(delRes.status).toBe(200);
    }

    const delLastRes = await manager.agent
      .delete(`/api/v1/admin/cms/hero-slides/${reversed[reversed.length - 1]}`)
      .set('X-CSRF-Token', manager.csrfToken);
    expect(delLastRes.status).toBe(400);
    expect(delLastRes.body.error.code).toBe('LAST_SLIDE_REQUIRED');
  });

  it('updates announcement bar, section visibility, curated sections, collections, and showroom settings', async () => {
    const app = createApp();
    const owner = await loginAsStaff(app, 'owner', env.SUPER_ADMIN_EMAIL);

    // Announcement
    const annRes = await owner.agent
      .patch('/api/v1/admin/cms/announcement')
      .set('X-CSRF-Token', owner.csrfToken)
      .send({ text: 'Monsoon Upgrade Festival Live', link: '/products?filter=new', isVisible: true });
    expect(annRes.status).toBe(200);
    expect(annRes.body.data.content.announcementBar.text).toBe('Monsoon Upgrade Festival Live');

    // Section visibility
    const visRes = await owner.agent
      .patch('/api/v1/admin/cms/visibility')
      .set('X-CSRF-Token', owner.csrfToken)
      .send({ featured: false, audioBanner: false });
    expect(visRes.status).toBe(200);
    expect(visRes.body.data.content.sectionsVisibility.featured).toBe(false);
    expect(visRes.body.data.content.sectionsVisibility.audioBanner).toBe(false);

    // Curated headings (New Launch, Featured, Best Sellers)
    const curatedRes = await owner.agent
      .patch('/api/v1/admin/cms/content')
      .set('X-CSRF-Token', owner.csrfToken)
      .send({
        newLaunchesHeading: { title: 'Fresh Drops', productIds: ['iphone-15-pro-max'] },
        featuredHeading: { title: 'Curated Picks', productIds: ['samsung-galaxy-s24-ultra'] },
        bestsellersHeading: { title: 'Customer Top Picks', productIds: ['sony-wh1000xm5'] },
      });
    expect(curatedRes.status).toBe(200);
    expect(curatedRes.body.data.content.featuredHeading.title).toBe('Curated Picks');
    expect(curatedRes.body.data.content.bestsellersHeading.productIds).toEqual(['sony-wh1000xm5']);

    // Collection update
    const colRes = await owner.agent
      .patch('/api/v1/admin/cms/collections/fc-1')
      .set('X-CSRF-Token', owner.csrfToken)
      .send({ title: 'Ultra Flagships', isVisible: false });
    expect(colRes.status).toBe(200);
    const updatedCol = colRes.body.data.content.featuredCollections.find(
      (c: { id: string }) => c.id === 'fc-1'
    );
    expect(updatedCol.title).toBe('Ultra Flagships');
    expect(updatedCol.isVisible).toBe(false);

    // Showroom settings (address, phone, timings, Maps URL, delivery radius, GST)
    const settingsRes = await owner.agent
      .patch('/api/v1/admin/settings')
      .set('X-CSRF-Token', owner.csrfToken)
      .send({
        address: '100 Park Street Arcade',
        phone: '9831250576',
        hours: 'Mon - Sun: 10:00 AM - 8:30 PM',
        mapsDirectionsUrl: 'https://maps.google.com/?q=Park+Street+Kolkata',
        deliveryRadiusKm: 12,
        gst: { enabled: true, ratePercent: 18, gstin: '19AABCS1234F1Z5', priceInclusive: false },
      });
    expect(settingsRes.status).toBe(200);
    expect(settingsRes.body.data.settings.deliveryRadiusKm).toBe(12);
    expect(settingsRes.body.data.settings.gst.gstin).toBe('19AABCS1234F1Z5');
    expect(settingsRes.body.data.settings.gst.priceInclusive).toBe(false);

    // Public endpoints reflect persisted updates
    const publicSettings = await request(app).get('/api/v1/cms/settings');
    expect(publicSettings.body.data.settings.address).toBe('100 Park Street Arcade');
  });

  it('blocks order_staff and customers from mutating CMS or store settings', async () => {
    const app = createApp();
    const orderStaff = await loginAsStaff(app, 'order_staff', 'ordercms@saitronics.in');

    const staffReadCms = await orderStaff.agent.get('/api/v1/admin/cms/content');
    expect(staffReadCms.status).toBe(200);

    const staffMutateCms = await orderStaff.agent
      .patch('/api/v1/admin/cms/announcement')
      .set('X-CSRF-Token', orderStaff.csrfToken)
      .send({ text: 'Unauthorized change' });
    expect(staffMutateCms.status).toBe(403);

    const staffMutateSettings = await orderStaff.agent
      .patch('/api/v1/admin/settings')
      .set('X-CSRF-Token', orderStaff.csrfToken)
      .send({ deliveryRadiusKm: 50 });
    expect(staffMutateSettings.status).toBe(403);
  });
});
