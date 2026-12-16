import { MongoMemoryServer } from 'mongodb-memory-server';
import { beforeAll, afterAll } from 'vitest';
import { connectDB, disconnectDB } from '../config/db';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-must-be-at-least-32-chars-long';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/saitronics_test';
process.env.CORS_ORIGIN = 'http://localhost:3000';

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
