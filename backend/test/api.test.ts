// Integration test: requires DATABASE_URL pointing to a disposable Postgres.
import { test, before, after } from 'node:test';
import assert from 'node:assert';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Pool } from 'pg';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
const skip = !process.env.DATABASE_URL;

let server: Server;
let base: string;
let pool: Pool;

before(async () => {
  if (skip) return;
  const db = await import('../src/db');
  pool = db.pool;
  await db.migrate();
  const { createApp } = await import('../src/app');
  server = createApp().listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  if (skip) return;
  server.close();
  await pool.end();
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = async (method: string, path: string, body?: unknown, token?: string): Promise<{ status: number; body: any }> => {
  const res = await fetch(base + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
};

test('full flow: signup, plan, exercise, workout, sets, history', { skip }, async () => {
  const mail = `test-${Date.now()}@example.com`;
  const signup = await call('POST', '/api/auth/signup', { name: 'Tester', mail, password: 'secret12' });
  assert.equal(signup.status, 201);
  const dup = await call('POST', '/api/auth/signup', { name: 'Tester', mail, password: 'secret12' });
  assert.equal(dup.status, 409);
  const login = await call('POST', '/api/auth/login', { mail: mail.toUpperCase(), password: 'secret12' });
  assert.equal(login.status, 200);
  const bad = await call('POST', '/api/auth/login', { mail, password: 'wrong' });
  assert.equal(bad.status, 401);
  const t = login.body.token;

  assert.equal((await call('GET', '/api/training-plans')).status, 401);

  const plan = await call('POST', '/api/training-plans', { name: 'Push' }, t);
  assert.equal(plan.status, 201);
  const planId = plan.body.id;

  const ex = await call('POST', `/api/training-plans/${planId}/exercises`, { name: 'Bankdruecken', sets: 3 }, t);
  assert.equal(ex.status, 201);
  assert.equal(ex.body.sets, 3);

  const plans = await call('GET', '/api/training-plans', null, t);
  assert.equal(plans.body[0].exerciseCount, 1);

  const plan2 = await call('POST', '/api/training-plans', { name: 'Ganzkoerper' }, t);
  const avail = await call('GET', `/api/training-plans/${plan2.body.id}/exercises/available`, null, t);
  assert.equal(avail.body.length, 1);
  assert.equal((await call('PUT', `/api/training-plans/${plan2.body.id}/exercises/${ex.body.id}`, null, t)).status, 204);
  const list2 = await call('GET', `/api/training-plans/${plan2.body.id}/exercises`, null, t);
  assert.equal(list2.body.length, 1);

  const w = await call('POST', '/api/workouts', { trainingPlanId: planId }, t);
  assert.equal(w.status, 201);
  const s1 = await call('POST', `/api/workouts/${w.body.id}/sets`, { exerciseId: ex.body.id, setNumber: 1, reps: 10, weight: 60 }, t);
  assert.equal(s1.status, 201);
  await call('POST', `/api/workouts/${w.body.id}/sets`, { exerciseId: ex.body.id, setNumber: 2, reps: 8, weight: 62.5 }, t);
  const done = await call('POST', `/api/workouts/${w.body.id}/complete`, {}, t);
  assert.ok(done.body.completedAt);

  const detail = await call('GET', `/api/workouts/${w.body.id}`, null, t);
  assert.equal(detail.body.sets.length, 2);
  assert.equal(detail.body.sets[1].weight, 62.5);

  const hist = await call('GET', `/api/workouts?trainingPlanId=${planId}`, null, t);
  assert.equal(hist.body[0].setCount, 2);

  const exHist = await call('GET', `/api/exercises/${ex.body.id}/history`, null, t);
  assert.equal(exHist.body.length, 2);

  assert.equal((await call('GET', '/api/training-plans/not-a-uuid', null, t)).status, 400);

  // Another user cannot see the plan
  const other = await call('POST', '/api/auth/signup', { name: 'B', mail: `b-${mail}`, password: 'secret12' }, null);
  assert.equal((await call('GET', `/api/training-plans/${planId}`, null, other.body.token)).status, 404);

  assert.equal((await call('DELETE', `/api/training-plans/${planId}`, null, t)).status, 204);
  assert.equal((await call('GET', `/api/training-plans/${planId}`, null, t)).status, 404);
});
