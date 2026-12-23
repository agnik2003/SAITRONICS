import { Product } from '../models/Product';
import { Review } from '../models/Review';
import { recalculateProductRating } from '../services/review.service';

interface SeedReviewSeed {
  productSlug: string;
  customerName: string;
  rating: number;
  title: string;
  comment: string;
  status: 'approved' | 'pending' | 'hidden';
  verifiedPurchase: boolean;
}

const INITIAL_REVIEWS: SeedReviewSeed[] = [
  {
    productSlug: 'iphone-15-pro-max',
    customerName: 'Marcus Arilius',
    rating: 5,
    title: 'Titanium finish & A17 Pro speed unmatched',
    comment:
      'Picked this up at the Uttarpara showroom with doorstep setup assistance. Battery comfortably lasts a full day and 5x telephoto shots are crisp.',
    status: 'approved',
    verifiedPurchase: true,
  },
  {
    productSlug: 'samsung-galaxy-s24-ultra',
    customerName: 'Aarav Patel',
    rating: 5,
    title: 'Anti-reflective display is a game changer outdoors',
    comment:
      'Gorilla Armor makes midday readability effortless. S Pen latency feels instantaneous and Galaxy AI translation saved me on a trip.',
    status: 'approved',
    verifiedPurchase: true,
  },
  {
    productSlug: 'sony-wh1000xm5',
    customerName: 'Jordan Taylor',
    rating: 5,
    title: 'LDAC wireless clarity and 30-hour endurance',
    comment:
      'Studio-quiet ANC for commutes and flights. Authentic sealed box verified right at checkout.',
    status: 'approved',
    verifiedPurchase: true,
  },
  {
    productSlug: 'macbook-pro-14-m3-pro',
    customerName: 'Vikramaditya Roy',
    rating: 5,
    title: 'Space Black anodization resists fingerprints cleanly',
    comment:
      'Handles 4K timeline renders silently with accurate Liquid Retina XDR color.',
    status: 'approved',
    verifiedPurchase: true,
  },
  {
    productSlug: 'huawei-mate-70-rs',
    customerName: 'Rajesh K.',
    rating: 5,
    title: 'Exceptional flagship ceramic craftsmanship',
    comment:
      'Pending showroom review awaiting moderator approval.',
    status: 'pending',
    verifiedPurchase: false,
  },
];

export async function seedReviewsIfEmpty(): Promise<{ seeded: boolean; count: number }> {
  const existing = await Review.countDocuments();
  if (existing > 0) {
    return { seeded: false, count: existing };
  }

  const slugs = INITIAL_REVIEWS.map((r) => r.productSlug);
  const products = await Product.find({ slug: { $in: slugs } });
  const bySlug = new Map(products.map((p) => [p.slug, p]));

  let inserted = 0;
  const touchedProductIds = new Set<string>();

  for (const item of INITIAL_REVIEWS) {
    const product = bySlug.get(item.productSlug);
    if (!product) continue;

    await Review.create({
      productId: product._id,
      productName: product.name,
      productSlug: product.slug,
      customerName: item.customerName,
      rating: item.rating,
      title: item.title,
      comment: item.comment,
      status: item.status,
      verifiedPurchase: item.verifiedPurchase,
    });
    inserted += 1;
    if (item.status === 'approved') {
      touchedProductIds.add(product._id.toString());
    }
  }

  for (const pid of touchedProductIds) {
    await recalculateProductRating(pid);
  }

  return { seeded: inserted > 0, count: inserted };
}
