import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import { uploadProductImage } from '../services/upload.service';
import { BadRequestError } from '../utils/appError';
import { sendSuccess } from '../utils/apiResponse';

export async function uploadImage(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.file) {
    throw new BadRequestError('Please attach an image file in the "image" field');
  }

  const uploaded = await uploadProductImage(req.file);
  sendSuccess(res, uploaded, 201, 'Image uploaded successfully');
}
