import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import {
  cleanupUnusedMedia,
  deleteUploadedMedia,
  listUploadedMedia,
  moveUploadedMedia,
  UPLOAD_FOLDERS,
  uploadProductImage,
} from '../services/upload.service';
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
  sendSuccess(res, { files, folders: [...UPLOAD_FOLDERS] });
}

export async function deleteUpload(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { publicId, force } = req.body as { publicId: string; force?: boolean };
  const result = await deleteUploadedMedia(publicId, { force: Boolean(force) });
  sendSuccess(res, result, 200, 'Image deleted successfully');
}

export async function moveUpload(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { publicId, targetFolder } = req.body as { publicId: string; targetFolder: string };
  const result = await moveUploadedMedia(publicId, targetFolder);
  sendSuccess(res, result, 200, `Moved file to uploads/${result.folder}`);
}

export async function cleanupUploads(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { folder } = req.body as { folder?: string };
  const result = await cleanupUnusedMedia(folder || 'banners');
  sendSuccess(
    res,
    result,
    200,
    result.deletedCount > 0
      ? `Cleaned up ${result.deletedCount} unused file(s)`
      : 'No unused files found to clean up'
  );
}
