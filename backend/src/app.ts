import express, { Express, Request } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env, isOriginAllowed } from './config/env';
import { csrfProtection } from './middleware/csrf';
import { createApiRateLimiter } from './middleware/rateLimiter';
import { sanitizeRequest } from './middleware/sanitize';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { ApiRouterOptions, createApiRouter } from './routes';
import { LEGACY_BACKEND_UPLOADS_DIR, LOCAL_UPLOADS_DIR } from './services/upload.service';

export interface RequestWithRawBody extends Request {
  rawBody?: Buffer;
}

export interface CreateAppOptions extends ApiRouterOptions {
  apiMax?: number;
}

/**
 * Builds and configures the Express application instance.
 */
export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (isOriginAllowed(origin, env.corsOrigins)) {
          callback(null, true);
          return;
        }
        callback(new Error('CORS_ORIGIN_DENIED'));
      },
      credentials: true,
    })
  );

  app.use(
    express.json({
      limit: '1mb',
      verify(req, _res, buf) {
        (req as RequestWithRawBody).rawBody = buf;
      },
    })
  );
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser());

  app.use('/uploads', express.static(LOCAL_UPLOADS_DIR));
  if (LEGACY_BACKEND_UPLOADS_DIR !== LOCAL_UPLOADS_DIR) {
    app.use('/uploads', express.static(LEGACY_BACKEND_UPLOADS_DIR));
  }

  app.use(sanitizeRequest);
  app.use('/api', createApiRateLimiter(options.apiMax));
  app.use('/api', csrfProtection);

  const apiRoutes = createApiRouter({
    loginMax: options.loginMax,
    resetMax: options.resetMax,
    otpMax: options.otpMax,
    directOrderMax: options.directOrderMax,
    paymentMax: options.paymentMax,
    inquiryMax: options.inquiryMax,
  });
  app.use('/api/v1', apiRoutes);
  app.use('/api', apiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
