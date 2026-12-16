import express, { Express, Request } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import { apiRateLimiter } from './middleware/rateLimiter';
import { sanitizeRequest } from './middleware/sanitize';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import apiRoutes from './routes';

export interface RequestWithRawBody extends Request {
  rawBody?: Buffer;
}

/**
 * Builds and configures the Express application instance.
 */
export function createApp(): Express {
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
        if (!origin || env.corsOrigins.includes(origin)) {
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

  app.use(sanitizeRequest);
  app.use('/api', apiRateLimiter);

  app.use('/api/v1', apiRoutes);
  app.use('/api', apiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
