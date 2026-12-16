import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import * as reviewService from '../services/review.service';
import { sendSuccess } from '../utils/apiResponse';

export async function getProductReviews(req: AuthenticatedRequest, res: Response): Promise<void> {
  const result = await reviewService.listPublicProductReviews(req.params.slug);
  sendSuccess(res, result);
}

export async function createProductReview(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const review = await reviewService.submitProductReview({
    slugOrId: req.params.slug,
    customerName: req.body.customerName,
    rating: req.body.rating,
    title: req.body.title,
    comment: req.body.comment,
    user: req.user,
  });
  sendSuccess(
    res,
    { review },
    201,
    'Review submitted and queued for moderator approval'
  );
}

export async function getAdminReviews(req: AuthenticatedRequest, res: Response): Promise<void> {
  const result = await reviewService.listAdminReviews({
    status: typeof req.query.status === 'string'
      ? (req.query.status as 'all' | 'approved' | 'pending' | 'hidden')
      : undefined,
    rating: req.query.rating ? Number(req.query.rating) : undefined,
    search: typeof req.query.search === 'string' ? req.query.search : undefined,
  });
  sendSuccess(res, result);
}

export async function postAdminReview(req: AuthenticatedRequest, res: Response): Promise<void> {
  const review = await reviewService.createAdminReview({
    ...req.body,
    actor: req.user!,
  });
  sendSuccess(res, { review }, 201, 'Review published');
}

export async function patchReviewStatus(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const review = await reviewService.moderateReview({
    reviewId: req.params.id,
    status: req.body.status,
    actor: req.user!,
  });
  sendSuccess(res, { review }, 200, `Review marked as ${review.status}`);
}

export async function removeReview(req: AuthenticatedRequest, res: Response): Promise<void> {
  await reviewService.deleteReview(req.params.id);
  sendSuccess(res, { deleted: true }, 200, 'Review deleted');
}
