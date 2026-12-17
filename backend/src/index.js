const { createApp } = require('./app');
const { migrate, pool } = require('./db');

const port = Number(process.env.PORT) || 3000;

const start = async () => {
  await migrate();
  const server = createApp().listen(port, '0.0.0.0', () => {
    console.log(`Backend laeuft auf Port ${port}`);
  });
  const shutdown = () => server.close(() => pool.end().then(() => process.exit(0)));
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
};

start().catch((err) => {
  console.error('Start fehlgeschlagen:', err);
  process.exit(1);
});
