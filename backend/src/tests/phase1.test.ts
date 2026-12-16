import express from 'express';
import request from 'supertest';
import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { createApp } from '../app';
import { loadEnv } from '../config/env';
import { validate } from '../middleware/validate';
import { sanitizeRequest, sanitizeValue } from '../middleware/sanitize';
import { errorHandler } from '../middleware/errorHandler';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';
import { BadRequestError } from '../utils/appError';

describe('Phase 1: Setup, Database, Validation & Error Handling', () => {
  const app = createApp();

  it('loads and validates environment configuration cleanly', () => {
    const config = loadEnv({
      NODE_ENV: 'test',
      PORT: '5001',
      CORS_ORIGIN: 'http://localhost:3000,https://saitronics.com',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/saitronics',
      JWT_SECRET: 'super-secret-jwt-token-over-16',
      ENABLE_COD: 'true',
      ENABLE_PAY_AT_STORE: 'false',
    });

    expect(config.PORT).toBe(5001);
    expect(config.corsOrigins).toEqual(['http://localhost:3000', 'https://saitronics.com']);
    expect(config.ENABLE_COD).toBe(true);
    expect(config.ENABLE_PAY_AT_STORE).toBe(false);
    expect(config.integrations.razorpayConfigured).toBe(false);

    expect(() =>
      loadEnv({
        MONGODB_URI: '',
        JWT_SECRET: 'short',
      })
    ).toThrow(/Invalid environment configuration/);
  });

  it('returns unified health response with connected MongoDB and security headers', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.database).toBe('connected');
    expect(res.body.data.timezone).toBe('Asia/Kolkata');
    expect(res.body.data.currency).toBe('INR');
  });

  it('returns consistent 404 error format for unknown routes', async () => {
    const res = await request(app).get('/api/v1/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: 'Route GET /api/v1/does-not-exist not found',
      },
    });
  });

  it('enforces restricted CORS origins', async () => {
    const allowed = await request(app)
      .get('/api/health')
      .set('Origin', 'http://localhost:3000');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:3000');

    const denied = await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil.example.com');
    expect(denied.status).toBe(403);
    expect(denied.body.success).toBe(false);
    expect(denied.body.error.code).toBe('CORS_FORBIDDEN');
  });

  it('validates requests with Zod, sanitizes NoSQL operators, and handles errors uniformly', async () => {
    const testApp = express();
    testApp.use(express.json());
    testApp.use(sanitizeRequest);

    const bodySchema = z.object({
      name: z.string().min(2),
      qty: z.number().int().positive(),
    });

    testApp.post(
      '/test',
      validate({ body: bodySchema }),
      asyncHandler(async (req, res) => {
        if (req.body.name === 'fail') {
          throw new BadRequestError('Triggered bad request');
        }
        sendSuccess(res, req.body, 201, 'Created');
      })
    );

    testApp.use(errorHandler);

    const invalid = await request(testApp).post('/test').send({ name: 'A', qty: -1 });
    expect(invalid.status).toBe(400);
    expect(invalid.body.success).toBe(false);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
    expect(invalid.body.error.details.length).toBeGreaterThanOrEqual(2);

    const valid = await request(testApp)
      .post('/test')
      .send({ name: 'iPhone', qty: 2, $gt: 0, extra: 'ignored' });
    expect(valid.status).toBe(201);
    expect(valid.body).toEqual({
      success: true,
      message: 'Created',
      data: { name: 'iPhone', qty: 2 },
    });

    const operational = await request(testApp).post('/test').send({ name: 'fail', qty: 1 });
    expect(operational.status).toBe(400);
    expect(operational.body.error.code).toBe('BAD_REQUEST');

    const malformed = await request(testApp)
      .post('/test')
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('INVALID_JSON');
  });

  it('strips dangerous keys and NUL bytes during sanitization', () => {
    const cleaned = sanitizeValue({
      email: 'user@example.com\0',
      $where: '1 === 1',
      nested: {
        'a.b': 'dotted',
        safe: 'ok',
      },
    });

    expect(cleaned).toEqual({
      email: 'user@example.com',
      nested: { safe: 'ok' },
    });
  });
});
