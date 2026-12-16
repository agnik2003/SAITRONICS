import { Request, Response } from 'express';
import { getDBStatus } from '../config/db';
import { env } from '../config/env';
import { sendSuccess } from '../utils/apiResponse';

/**
 * Reports service health, database connectivity, and configured integration status.
 */
export function getHealth(_req: Request, res: Response): void {
  sendSuccess(res, {
    status: 'ok',
    service: 'saitronics-api',
    environment: env.NODE_ENV,
    timezone: env.TZ,
    currency: 'INR',
    database: getDBStatus(),
    integrations: env.integrations,
    timestamp: new Date().toISOString(),
  });
}
