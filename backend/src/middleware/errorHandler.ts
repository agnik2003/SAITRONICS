import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import { ZodError } from 'zod';
import { env } from '../config/env';
import { AppError, ErrorDetail } from '../utils/appError';
import { sendError } from '../utils/apiResponse';

/**
 * Handles unmatched routes by forwarding a structured 404 error.
 */
export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(`Route ${req.method} ${req.originalUrl} not found`, 404, 'ROUTE_NOT_FOUND'));
}

/**
 * Centralized Express error handler converting all known and unexpected
 * errors into the unified API error response format.
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): Response {
  if (err instanceof AppError) {
    return sendError(res, err.statusCode, err.code, err.message, err.details);
  }

  if (err instanceof ZodError) {
    const details: ErrorDetail[] = err.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    return sendError(res, 400, 'VALIDATION_ERROR', 'Validation failed', details);
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const details: ErrorDetail[] = Object.values(err.errors).map((item) => ({
      field: item.path,
      message: item.message,
    }));
    return sendError(res, 400, 'MONGOOSE_VALIDATION_ERROR', 'Validation failed', details);
  }

  if (err instanceof mongoose.Error.CastError) {
    return sendError(res, 400, 'INVALID_ID', `Invalid value for ${err.path}`);
  }

  if (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code: number }).code === 11000
  ) {
    const keyValue = (err as { keyValue?: Record<string, unknown> }).keyValue;
    const duplicateField = keyValue ? Object.keys(keyValue)[0] : 'field';
    return sendError(res, 409, 'DUPLICATE_KEY', `Duplicate value for ${duplicateField}`);
  }

  if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
    return sendError(res, 400, 'INVALID_JSON', 'Malformed JSON request payload');
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return sendError(res, 413, 'FILE_TOO_LARGE', 'Uploaded image exceeds the 10 MB limit');
    }
    return sendError(res, 400, 'UPLOAD_ERROR', err.message);
  }

  if (err instanceof Error && err.message === 'CORS_ORIGIN_DENIED') {
    return sendError(res, 403, 'CORS_FORBIDDEN', 'Origin not allowed by CORS policy');
  }

  if (env.NODE_ENV !== 'test') {
    console.error('[UnhandledError]', err);
  }

  const message =
    env.NODE_ENV === 'production'
      ? 'An unexpected internal server error occurred'
      : err instanceof Error
        ? err.message
        : 'Internal server error';

  return sendError(res, 500, 'INTERNAL_ERROR', message);
}
