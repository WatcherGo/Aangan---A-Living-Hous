import express, { NextFunction, Request, Response } from 'express';
import { createSarvamRouter } from './sarvamRoutes.ts';

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));
  app.use('/api/sarvam', createSarvamRouter());

  // Never let unknown /api/* paths fall through to SPA index.html
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Return JSON for middleware errors (e.g., malformed JSON or payload too large)
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const errObj = err as { status?: number; statusCode?: number; message?: string };
    const status =
      typeof errObj?.status === 'number' && errObj.status >= 400
        ? errObj.status
        : typeof errObj?.statusCode === 'number' && errObj.statusCode >= 400
          ? errObj.statusCode
          : 500;
    if (req.originalUrl.startsWith('/api')) {
      res.status(status).json({
        error: errObj?.message || 'Unexpected server error.',
      });
      return;
    }
    next(err);
  });

  return app;
}

const app = createApp();
export default app;
