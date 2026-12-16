import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app';
import { env } from '../config/env';
import { Product } from '../models/Product';
import { RecommendationConfig } from '../models/RecommendationConfig';
import { User, UserRole } from '../models/User';
import { hashPassword } from '../services/auth.service';

async function getGuestAgent(app: ReturnType<typeof createApp>) {
  const agent = request.agent(app);
  const res = await agent.get('/api/v1/auth/csrf-token');
  return { agent, csrfToken: res.body.data.csrfToken as string };
}

async function loginStaff(
  app: ReturnType<typeof createApp>,
  role: UserRole,
  email: string
) {
  const passwordHash = await hashPassword('StaffPass123!');
  await User.create({
    name: `${role} user`,
    email,
    passwordHash,
    role,
    isActive: true,
  });

  const agent = request.agent(app);
  const preRes = await agent.get('/api/v1/auth/csrf-token');
  const loginRes = await agent
    .post('/api/v1/admin/auth/login')
    .set('X-CSRF-Token', preRes.body.data.csrfToken as string)
    .send({ email, password: 'StaffPass123!' });
  expect(loginRes.status).toBe(200);
  const csrfRes = await agent.get('/api/v1/auth/csrf-token');
  return {
    agent,
    csrfToken: csrfRes.body.data.csrfToken as string,
  };
}

describe('Phase 8: Help Me Choose Recommendations, ML Fallback & Admin Controls', () => {
  const originalMlUrl = env.ML_SERVICE_URL;
  const originalMlKey = env.ML_SERVICE_API_KEY;
  const originalMlConfigured = env.integrations.mlConfigured;
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    env.ML_SERVICE_URL = '';
    env.ML_SERVICE_API_KEY = '';
    env.integrations.mlConfigured = false;
    globalThis.fetch = originalFetch;

    await Promise.all([
      Product.deleteMany({}),
      RecommendationConfig.deleteMany({}),
      User.deleteMany({}),
    ]);
  });

  afterEach(() => {
    env.ML_SERVICE_URL = originalMlUrl;
    env.ML_SERVICE_API_KEY = originalMlKey;
    env.integrations.mlConfigured = originalMlConfigured;
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('serves /api/recommendations for in-stock published products only with clear reasons', async () => {
    await Product.create([
      {
        name: 'OutOfStock Ultra Cam',
        slug: 'out-of-stock-ultra-cam',
        brand: 'Huawei',
        category: 'smartphones',
        price: 119999,
        shortDescription: '200MP Periscope Flagship',
        description: 'Zero stock flagship.',
        stockCount: 0,
        inStock: false,
        status: 'published',
        specifications: { Camera: '200MP Variable Aperture Periscope', Battery: '5500 mAh' },
      },
      {
        name: 'Draft Gaming Beast',
        slug: 'draft-gaming-beast',
        brand: 'Xiaomi',
        category: 'smartphones',
        price: 69999,
        shortDescription: 'Draft model',
        description: 'Unpublished model.',
        stockCount: 10,
        inStock: true,
        status: 'draft',
      },
      {
        name: 'Galaxy S24 Ultra Camera Edition',
        slug: 'galaxy-s24-ultra-cam',
        brand: 'Samsung',
        category: 'smartphones',
        price: 119999,
        shortDescription: '200MP Quad Tele & Snapdragon 8 Gen 3',
        description: 'Pro photography and S-Pen flagship.',
        stockCount: 7,
        inStock: true,
        status: 'published',
        rating: 4.9,
        highlights: ['200MP Quad Tele System', '5000 mAh All-Day Battery'],
        specifications: {
          Camera: '200MP Periscope 5x Optical Telephoto 8K Video',
          Processor: 'Snapdragon 8 Gen 3',
          Display: '120Hz Dynamic AMOLED 2X',
          Battery: '5000 mAh 45W Fast Charge',
        },
      },
      {
        name: 'Everyday Compact 5G',
        slug: 'everyday-compact-5g',
        brand: 'OnePlus',
        category: 'smartphones',
        price: 42999,
        shortDescription: 'Clean compact daily driver',
        description: 'Affordable everyday handset.',
        stockCount: 12,
        inStock: true,
        status: 'published',
        rating: 4.5,
        specifications: {
          Camera: '50MP OIS Main',
          Processor: 'Snapdragon 7+ Gen 3',
          Display: '120Hz AMOLED',
          Battery: '5500 mAh 100W SuperVOOC',
        },
      },
    ]);

    const app = createApp();
    const { agent, csrfToken } = await getGuestAgent(app);

    // Works via documented /api/recommendations (POST & GET)
    const postRes = await agent
      .post('/api/recommendations')
      .set('X-CSRF-Token', csrfToken)
      .send({
        budgetPreset: '90k-140k',
        category: 'smartphones',
        useCase: 'photography',
        camera: 'pro',
        gaming: 'moderate',
        battery: 'all-day',
      });

    expect(postRes.status).toBe(200);
    expect(postRes.body.data.engine).toBe('rule-based');
    expect(postRes.body.data.totalInStockEvaluated).toBe(2);

    const recs = postRes.body.data.recommendations as Array<{
      product: { slug: string };
      matchScore: number;
      reasons: string[];
      availableStock: number;
    }>;

    // Must exclude out-of-stock & draft devices
    const slugs = recs.map((r) => r.product.slug);
    expect(slugs).not.toContain('out-of-stock-ultra-cam');
    expect(slugs).not.toContain('draft-gaming-beast');
    expect(recs[0].product.slug).toBe('galaxy-s24-ultra-cam');
    expect(recs[0].reasons.length).toBeGreaterThanOrEqual(2);
    expect(recs[0].availableStock).toBe(7);

    // Budget under 50k via GET /api/recommendations favors Everyday Compact 5G
    const getRes = await request(app).get(
      '/api/recommendations?budgetPreset=under-50k&useCase=everyday&camera=casual&gaming=moderate&battery=endurance'
    );
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.recommendations[0].product.slug).toBe('everyday-compact-5g');
  });

  it('calls ML_SERVICE_URL when configured, filters out-of-stock ML hits, and falls back on error or timeout', async () => {
    const inStockA = await Product.create({
      name: 'InStock Alpha',
      slug: 'instock-alpha',
      brand: 'Apple',
      category: 'smartphones',
      price: 129900,
      shortDescription: 'A17 Pro Titanium',
      description: 'Flagship iPhone.',
      stockCount: 5,
      inStock: true,
      status: 'published',
    });

    const outOfStockB = await Product.create({
      name: 'OutOfStock Beta',
      slug: 'out-of-stock-beta',
      brand: 'Sony',
      category: 'smartphones',
      price: 99999,
      shortDescription: 'Out of stock model',
      description: 'Unavailable.',
      stockCount: 0,
      inStock: false,
      status: 'published',
    });

    const app = createApp();
    env.ML_SERVICE_URL = 'https://ml.saitronics.internal/recommend';
    env.ML_SERVICE_API_KEY = 'secret-ml-key';
    env.integrations.mlConfigured = true;

    // 1. Happy path ML response containing 1 out-of-stock + 1 valid in-stock device
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        recommendations: [
          {
            productId: outOfStockB._id.toString(),
            score: 99,
            reasons: ['ML hallucinated an out-of-stock phone'],
          },
          {
            productId: inStockA._id.toString(),
            score: 96,
            reasons: ['ML ranker selected for A17 Pro performance'],
          },
        ],
      }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const mlRes = await request(app).get('/api/recommendations?useCase=gaming&camera=pro');
    expect(mlRes.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(mlRes.body.data.engine).toBe('ml-service');
    expect(mlRes.body.data.fallbackUsed).toBe(false);
    expect(mlRes.body.data.recommendations).toHaveLength(1);
    expect(mlRes.body.data.recommendations[0].product.slug).toBe('instock-alpha');
    expect(mlRes.body.data.recommendations[0].matchScore).toBe(96);

    // 2. ML service error triggers automatic rule-based fallback
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('ETIMEDOUT timeout')) as unknown as typeof fetch;

    const fallbackRes = await request(app).get('/api/recommendations?useCase=gaming&camera=pro');
    expect(fallbackRes.status).toBe(200);
    expect(fallbackRes.body.data.engine).toBe('rule-based');
    expect(fallbackRes.body.data.mlConfigured).toBe(true);
    expect(fallbackRes.body.data.fallbackUsed).toBe(true);
    expect(fallbackRes.body.data.fallbackReason).toContain('ETIMEDOUT');
    expect(fallbackRes.body.data.recommendations[0].product.slug).toBe('instock-alpha');
  });

  it('allows owner and manager to customize recommendation weights & questions while blocking order_staff', async () => {
    const app = createApp();
    const { agent: staffAgent, csrfToken: staffCsrf } = await loginStaff(
      app,
      'order_staff',
      'staff-rec@saitronics.com'
    );
    const { agent: managerAgent, csrfToken: managerCsrf } = await loginStaff(
      app,
      'manager',
      'mgr-rec@saitronics.com'
    );

    const initialConfig = await request(app).get('/api/recommendations/config');
    expect(initialConfig.status).toBe(200);
    expect(initialConfig.body.data.questions.length).toBe(5);

    const existingQuestions = initialConfig.body.data.questions;
    const updatedQuestions = existingQuestions.map((q: { stepKey: string; title: string }) =>
      q.stepKey === 'budget'
        ? { ...q, title: 'Select Your Ideal Flagship Spend' }
        : q
    );

    // order_staff blocked from editing weights/questions
    const staffBlock = await staffAgent
      .patch('/api/v1/admin/recommendations/config')
      .set('X-CSRF-Token', staffCsrf)
      .send({ maxResults: 3 });
    expect(staffBlock.status).toBe(403);

    // manager updates weights, maxResults, and custom budget title
    const patchRes = await managerAgent
      .patch('/api/v1/admin/recommendations/config')
      .set('X-CSRF-Token', managerCsrf)
      .send({
        weights: {
          budgetFit: 40,
          useCaseFit: 20,
          camera: 20,
          gaming: 10,
          battery: 5,
          ratingBonus: 5,
        },
        questions: updatedQuestions,
        maxResults: 3,
        mlTimeoutMs: 1800,
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.weights.budgetFit).toBe(40);
    expect(patchRes.body.data.maxResults).toBe(3);

    // Public config immediately reflects the Admin edit
    const publicAfter = await request(app).get('/api/recommendations/config');
    expect(publicAfter.status).toBe(200);
    expect(publicAfter.body.data.maxResults).toBe(3);
    expect(publicAfter.body.data.questions[0].title).toBe('Select Your Ideal Flagship Spend');
  });
});
