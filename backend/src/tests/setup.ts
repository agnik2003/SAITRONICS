import { MongoMemoryServer } from 'mongodb-memory-server';
import { beforeAll, afterAll } from 'vitest';
import { connectDB, disconnectDB } from '../config/db';
import { env } from '../config/env';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-must-be-at-least-32-chars-long';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/saitronics_test';
process.env.CORS_ORIGIN = 'http://localhost:3000';
process.env.SMTP_HOST = '';
process.env.SMTP_USER = '';
process.env.SMTP_PASS = '';

env.NODE_ENV = 'test';
env.SMTP_HOST = '';
env.SMTP_USER = '';
env.SMTP_PASS = '';
env.integrations.smtpConfigured = false;

let mongod: MongoMemoryServer | null = null;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create({
    instance: { launchTimeout: 30000 },
  });
  const uri = mongod.getUri();
  await connectDB(uri);
}, 40000);

afterAll(async () => {
  await disconnectDB();
  if (mongod) {
    await mongod.stop();
  }
});
