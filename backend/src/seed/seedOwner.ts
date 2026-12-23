import { connectDB, disconnectDB } from '../config/db';
import { env } from '../config/env';
import { User } from '../models/User';
import { hashPassword } from '../services/auth.service';

/**
 * Seeds or updates the Super Admin (Owner) account from .env credentials.
 */
export async function seedOwnerFromEnv(
  options: { strict?: boolean; forceReset?: boolean } = {}
): Promise<boolean> {
  const email = env.SUPER_ADMIN_EMAIL.trim().toLowerCase();
  const password = env.SUPER_ADMIN_PASSWORD.trim();

  if (!email || !password) {
    if (options.strict) {
      throw new Error('SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD must be set in .env');
    }
    return false;
  }

  const existing = await User.findOne({ email }).select('+passwordHash');
  if (existing) {
    if (!options.forceReset) {
      return false;
    }
    existing.role = 'owner';
    existing.isActive = true;
    existing.passwordHash = await hashPassword(password);
    if (!existing.name) existing.name = 'Saitronics Owner';
    await existing.save();
    return true;
  }

  const passwordHash = await hashPassword(password);
  await User.create({
    name: 'Saitronics Owner',
    email,
    passwordHash,
    role: 'owner',
    isActive: true,
  });

  return true;
}

if (require.main === module) {
  (async () => {
    await connectDB(env.MONGODB_URI);
    await seedOwnerFromEnv({ strict: true });
    console.log(`[Saitronics Seed] Owner account ensured for ${env.SUPER_ADMIN_EMAIL}`);
    await disconnectDB();
    process.exit(0);
  })().catch(async (err) => {
    console.error('[Saitronics Seed] Failed:', err);
    await disconnectDB();
    process.exit(1);
  });
}
