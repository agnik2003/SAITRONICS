import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import * as recommendationService from '../services/recommendation.service';
import { sendSuccess } from '../utils/apiResponse';

export async function getPublicRecommendationConfig(
  _req: Request,
  res: Response
): Promise<void> {
  const config = await recommendationService.getPublicRecommendationConfig();
  sendSuccess(res, config);
}

export async function getRecommendations(req: Request, res: Response): Promise<void> {
  const source = req.method === 'GET' ? req.query : req.body;
  const result = await recommendationService.generateRecommendations(
    source as recommendationService.RecommendationPreferences
  );
  sendSuccess(res, result);
}

export async function getAdminRecommendationConfig(
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const config = await recommendationService.getAdminRecommendationConfig();
  sendSuccess(res, config);
}

export async function updateAdminRecommendationConfig(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const config = await recommendationService.updateRecommendationConfig({
    ...req.body,
    actorId: req.user!.id,
  });
  sendSuccess(res, config, 200, 'Recommendation weights and questions updated');
}

export async function resetAdminRecommendationConfig(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const config = await recommendationService.resetRecommendationConfig(req.user!.id);
  sendSuccess(res, config, 200, 'Recommendation settings reset to defaults');
}
