import mongoose from 'mongoose';
import { AuthUser } from '../middleware/auth';
import { Order } from '../models/Order';
import { Product } from '../models/Product';
import { IReview, Review, ReviewStatus } from '../models/Review';
import { broadcastRealtimeEvent } from '../realtime/wsServer';
import { NotFoundError } from '../utils/appError';

export function toReviewDto(doc: IReview) {
  return {
    id: doc._id.toString(),
    productId: doc.productId.toString(),
    productName: doc.productName,
    productSlug: doc.productSlug,
    customerName: doc.customerName,
    rating: doc.rating,
    title: doc.title,
    comment: doc.comment,
    date: doc.createdAt.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }),
    createdAt: doc.createdAt.toISOString(),
    status: doc.status,
    verifiedPurchase: doc.verifiedPurchase,
  };
}

async function resolveProductBySlugOrId(identifier: string, publishedOnly = false) {
  const statusFilter = publishedOnly ? { status: 'published' as const } : {};
  const isObjectId = mongoose.Types.ObjectId.isValid(identifier);
  const product = isObjectId
    ? await Product.findOne({ ...statusFilter, $or: [{ _id: identifier }, { slug: identifier }] })
    : await Product.findOne({ ...statusFilter, slug: identifier.toLowerCase() });

  if (!product) {
    throw new NotFoundError('Product not found');
  }
  return product;
}

/**
 * Recomputes a product's rating and reviewCount from approved reviews in MongoDB.
 */
export async function recalculateProductRating(
  productId: string | mongoose.Types.ObjectId
): Promise<void> {
  const objId =
    typeof productId === 'string' ? new mongoose.Types.ObjectId(productId) : productId;

  const stats = await Review.aggregate<{ _id: null; count: number; avg: number }>([
    { $match: { productId: objId, status: 'approved' } },
    {
      $group: {
        _id: null,
        count: { $sum: 1 },
        avg: { $avg: '$rating' },
      },
    },
  ]);

  if (stats.length > 0 && stats[0].count > 0) {
    await Product.findByIdAndUpdate(objId, {
      $set: {
        reviewCount: stats[0].count,
        rating: Number(stats[0].avg.toFixed(1)),
      },
    });
  } else {
    await Product.findByIdAndUpdate(objId, {
      $set: {
        reviewCount: 0,
        rating: 0,
      },
    });
  }
}

export async function listPublicProductReviews(slugOrId: string) {
  const product = await resolveProductBySlugOrId(slugOrId, true);
  const docs = await Review.find({
    productId: product._id,
    status: 'approved',
  })
    .sort({ createdAt: -1 })
    .limit(100);

  const count = docs.length;
  const average =
    count > 0
      ? Number((docs.reduce((sum, r) => sum + r.rating, 0) / count).toFixed(1))
      : product.rating || 0;

  return {
    productId: product._id.toString(),
    productSlug: product.slug,
    summary: {
      average,
      count,
    },
    reviews: docs.map(toReviewDto),
  };
}

export async function submitProductReview(params: {
  slugOrId: string;
  customerName: string;
  rating: number;
  title?: string;
  comment: string;
  user?: AuthUser;
}) {
  const product = await resolveProductBySlugOrId(params.slugOrId, true);

  let verifiedPurchase = false;
  if (params.user) {
    const purchased = await Order.exists({
      userId: params.user.id,
      status: { $nin: ['cancelled', 'delivery_rejected'] },
      'items.productId': product._id,
    });
    verifiedPurchase = Boolean(purchased);
  }

  const created = await Review.create({
    productId: product._id,
    productName: product.name,
    productSlug: product.slug,
    userId: params.user ? new mongoose.Types.ObjectId(params.user.id) : undefined,
    customerName: params.user?.name || params.customerName,
    rating: params.rating,
    title: params.title?.trim() || 'Customer Review',
    comment: params.comment,
    status: 'pending',
    verifiedPurchase,
  });

  broadcastRealtimeEvent({
    domain: 'reviews',
    action: 'submitted',
    scope: 'admin',
    entityId: created._id.toString(),
  });
  return toReviewDto(created);
}

export async function listAdminReviews(filters: {
  status?: 'all' | ReviewStatus;
  rating?: number;
  search?: string;
}) {
  const query: Record<string, unknown> = {};
  if (filters.status && filters.status !== 'all') {
    query.status = filters.status;
  }
  if (filters.rating) {
    query.rating = filters.rating;
  }
  if (filters.search && filters.search.trim()) {
    const regex = new RegExp(
      filters.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
      'i'
    );
    query.$or = [
      { customerName: regex },
      { productName: regex },
      { title: regex },
      { comment: regex },
    ];
  }

  const [filteredDocs, allDocs] = await Promise.all([
    Review.find(query).sort({ createdAt: -1 }),
    Review.find().select('status rating'),
  ]);

  const total = allDocs.length;
  const approved = allDocs.filter((r) => r.status === 'approved').length;
  const pending = allDocs.filter((r) => r.status === 'pending').length;
  const hidden = allDocs.filter((r) => r.status === 'hidden').length;
  const avgRating =
    total > 0
      ? Number((allDocs.reduce((sum, r) => sum + r.rating, 0) / total).toFixed(1))
      : 0;

  return {
    reviews: filteredDocs.map(toReviewDto),
    stats: { total, approved, pending, hidden, avgRating },
  };
}

export async function createAdminReview(params: {
  productId: string;
  customerName: string;
  rating: number;
  title: string;
  comment: string;
  verifiedPurchase?: boolean;
  status?: ReviewStatus;
  actor: AuthUser;
}) {
  const product = await Product.findById(params.productId);
  if (!product) {
    throw new NotFoundError('Product not found');
  }

  const status: ReviewStatus = params.status ?? 'approved';
  const created = await Review.create({
    productId: product._id,
    productName: product.name,
    productSlug: product.slug,
    customerName: params.customerName,
    rating: params.rating,
    title: params.title,
    comment: params.comment,
    status,
    verifiedPurchase: params.verifiedPurchase ?? true,
    moderatedBy: new mongoose.Types.ObjectId(params.actor.id),
  });

  if (status === 'approved') {
    await recalculateProductRating(product._id);
    broadcastRealtimeEvent({ domain: 'products', action: 'rating_updated', scope: 'public', entityId: product._id.toString() });
  }

  broadcastRealtimeEvent({
    domain: 'reviews',
    action: 'created',
    scope: status === 'approved' ? 'public' : 'admin',
    entityId: created._id.toString(),
  });
  return toReviewDto(created);
}

export async function moderateReview(params: {
  reviewId: string;
  status: ReviewStatus;
  actor: AuthUser;
}) {
  const review = await Review.findById(params.reviewId);
  if (!review) {
    throw new NotFoundError('Review not found');
  }

  review.status = params.status;
  review.moderatedBy = new mongoose.Types.ObjectId(params.actor.id);
  await review.save();
  await recalculateProductRating(review.productId);

  broadcastRealtimeEvent({ domain: 'reviews', action: 'moderated', scope: 'public', entityId: review._id.toString() });
  broadcastRealtimeEvent({ domain: 'products', action: 'rating_updated', scope: 'public', entityId: review.productId.toString() });
  return toReviewDto(review);
}

export async function deleteReview(reviewId: string): Promise<void> {
  const deleted = await Review.findByIdAndDelete(reviewId);
  if (!deleted) {
    throw new NotFoundError('Review not found');
  }
  await recalculateProductRating(deleted.productId);
  broadcastRealtimeEvent({ domain: 'reviews', action: 'deleted', scope: 'public', entityId: reviewId });
  broadcastRealtimeEvent({ domain: 'products', action: 'rating_updated', scope: 'public', entityId: deleted.productId.toString() });
}
