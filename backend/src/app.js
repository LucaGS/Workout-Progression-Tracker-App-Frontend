const express = require('express');
const cors = require('cors');
const { requireAuth } = require('./auth');
const { query } = require('./db');

const createApp = () => {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.get('/', (_req, res) => res.json({ name: 'workout-tracker-backend', status: 'ok' }));
  app.get('/health', async (_req, res) => {
    try {
      await query('SELECT 1');
      res.json({ status: 'ok', db: 'ok' });
    } catch {
      res.status(503).json({ status: 'error', db: 'unreachable' });
    }
  });

  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/training-plans', requireAuth, require('./routes/trainingPlans'));
  app.use('/api/exercises', requireAuth, require('./routes/exercises'));
  app.use('/api/workouts', requireAuth, require('./routes/workouts'));

  app.use((_req, res) => res.status(404).json({ error: 'Route nicht gefunden' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Ungueltiges JSON' });
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    return res.status(status).json({ error: status >= 500 ? 'Interner Serverfehler' : err.message });
  });

  return app;
};

module.exports = { createApp };
