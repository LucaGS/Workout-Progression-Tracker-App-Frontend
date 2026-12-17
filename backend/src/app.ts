import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import { requireAuth } from './auth';
import { query } from './db';
import authRoutes from './routes/auth';
import trainingPlanRoutes from './routes/trainingPlans';
import exerciseRoutes from './routes/exercises';
import workoutRoutes from './routes/workouts';
import syncRoutes from './routes/sync';

export const createApp = () => {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '5mb' }));

  app.get('/', (_req, res) => res.json({ name: 'workout-tracker-backend', status: 'ok' }));
  app.get('/health', async (_req, res) => {
    try {
      await query('SELECT 1');
      res.json({ status: 'ok', db: 'ok' });
    } catch {
      res.status(503).json({ status: 'error', db: 'unreachable' });
    }
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/training-plans', requireAuth, trainingPlanRoutes);
  app.use('/api/exercises', requireAuth, exerciseRoutes);
  app.use('/api/workouts', requireAuth, workoutRoutes);
  app.use('/api/sync', requireAuth, syncRoutes);

  app.use((_req, res) => res.status(404).json({ error: 'Route nicht gefunden' }));

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Ungueltiges JSON' });
    const status: number = err.status || 500;
    if (status >= 500) console.error(err);
    return res.status(status).json({ error: status >= 500 ? 'Interner Serverfehler' : err.message });
  });

  return app;
};

