import express from 'express';
import { createSarvamRouter } from './sarvamRoutes.ts';

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));
  app.use('/api/sarvam', createSarvamRouter());
  return app;
}

const app = createApp();
export default app;
