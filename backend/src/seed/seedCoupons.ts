import { connectDB, disconnectDB } from '../config/db';
import { env } from '../config/env';
import { Coupon } from '../models/Coupon';

export const DEFAULT_COUPONS = [
  {
    code: 'WELCOME10',
    type: 'percentage' as const,
    value: 10,
    minOrder: 15000,
    maxDiscount: 5000,
    startDate: '2026-01-01',
    endDate: '2027-12-31',
    usageLimit: 500,
    usageCount: 42,
    isActive: true,
    description: '10% Welcome Discount for First-Time Showroom Patrons (Max ₹5,000)',
  },
  {
    code: 'FLAGSHIP5000',
    type: 'flat' as const,
    value: 5000,
    minOrder: 80000,
    startDate: '2026-10-01',
    endDate: '2027-06-30',
    usageLimit: 200,
    usageCount: 19,
    isActive: true,
    description: 'Flat ₹5,000 Off on Titanium & Ceramic Flagships',
  },
  {
    code: 'FESTIVE15',
    type: 'percentage' as const,
    value: 15,
    minOrder: 30000,
    maxDiscount: 10000,
    startDate: '2026-11-01',
    endDate: '2027-12-31',
    usageLimit: 150,
    usageCount: 28,
    isActive: true,
    description: 'Exclusive 15% Festive Privilege on Computing & Displays',
  },
  {
    code: 'AUDIO20',
    type: 'percentage' as const,
    value: 20,
    minOrder: 10000,
    maxDiscount: 4000,
    startDate: '2026-09-01',
    endDate: '2027-03-31',
    usageLimit: 300,
    usageCount: 57,
    isActive: true,
    description: '20% Off Sony & Marshall Audiophile Acoustics (Max ₹4,000)',
  },
  {
    code: 'VIPLUXURY',
    type: 'flat' as const,
    value: 10000,
    minOrder: 150000,
    startDate: '2026-01-01',
    endDate: '2027-12-31',
    usageLimit: 50,
    usageCount: 6,
    isActive: true,
    description: 'Ultra High-Value Private Client Rebate on MacBook Pro & Mate 70 RS',
  },
];

export async function seedCouponsIfEmpty(): Promise<{ seeded: boolean; count: number }> {
  const count = await Coupon.countDocuments();
  if (count > 0) {
    return { seeded: false, count };
  }
  await Coupon.insertMany(DEFAULT_COUPONS);
  return { seeded: true, count: DEFAULT_COUPONS.length };
}

if (require.main === module) {
  connectDB(env.MONGODB_URI)
    .then(() => seedCouponsIfEmpty())
    .then((res) => {
      console.log('Coupon seed check complete:', res);
      return disconnectDB();
    })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Coupon seed failed:', err);
      process.exit(1);
    });
}
