import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import { listUploadedMedia, uploadProductImage } from '../services/upload.service';
import { BadRequestError } from '../utils/appError';
import { sendSuccess } from '../utils/apiResponse';

export async function uploadImage(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.file) {
    throw new BadRequestError('Please attach an image file in the "image" field');
  }

  const folder = req.query.folder ?? (req.body as { folder?: unknown } | undefined)?.folder;
  const uploaded = await uploadProductImage(req.file, folder);
  sendSuccess(res, uploaded, 201, 'Image uploaded successfully');
}

export async function listUploads(req: AuthenticatedRequest, res: Response): Promise<void> {
  const folder = req.query.folder;
  const files = await listUploadedMedia(folder);
  sendSuccess(res, { files, folders: ['products', 'hero', 'collections', 'categories', 'brands', 'general'] });
}
