/* eslint-disable global-require */
// Local cache + background sync.
// The migration test always runs. The end-to-end test runs against a real backend:
//   SYNC_E2E_URL=http://127.0.0.1:3999 npx jest __tests__/sync.test.js

jest.mock('uuid', () => ({ v4: () => require('crypto').randomUUID() }));

jest.mock('expo-secure-store', () => {
  const store = new Map();
  return {
    getItemAsync: async (k) => (store.has(k) ? store.get(k) : null),
    setItemAsync: async (k, v) => {
      store.set(k, v);
    },
    deleteItemAsync: async (k) => {
      store.delete(k);
    },
  };
});

jest.mock('@react-native-community/netinfo', () => ({
  fetch: async () => ({ isConnected: true }),
  addEventListener: () => () => {},
}));

// Every jest module registry (= simulated device) gets its own in-memory SQLite DB.
jest.mock('../src/infrastructure/db/connection', () => {
  const { openTestDb } = require('./helpers/sqliteAdapter');
  const { runMigrations } = require('../src/infrastructure/db/migrations');
  let db = null;
  let init = null;
  return {
    getDb: async () => {
      if (db) return db;
      if (!init) {
        init = (async () => {
          const d = openTestDb();
          await d.execAsync('PRAGMA foreign_keys = ON;');
          await runMigrations(d);
          return d;
        })();
      }
      db = await init;
      return db;
    },
  };
});

const E2E_URL = process.env.SYNC_E2E_URL;
if (E2E_URL) process.env.EXPO_PUBLIC_API_URL = E2E_URL;

const loadDevice = () => {
  let device;
  jest.isolateModules(() => {
    device = {
      connection: require('../src/infrastructure/db/connection'),
      session: require('../src/services/session'),
      tokenStorage: require('../src/services/tokenStorage'),
      sync: require('../src/sync/syncEngine'),
      plans: require('../src/data/repositories/trainingPlanRepository').makeTrainingPlanRepository(),
      exercises: require('../src/data/repositories/exerciseRepository').makeExerciseRepository(),
      workouts: require('../src/data/repositories/workoutRepository').makeWorkoutRepository(),
    };
    device.sync.configureSync({ newId: () => require('crypto').randomUUID() });
  });
  return device;
};

describe('local migrations', () => {
  it('v3 keeps legacy exercises, sets and plan links and makes trainingPlanId optional', async () => {
    const { openTestDb } = require('./helpers/sqliteAdapter');
    const { migrations, runMigrations } = require('../src/infrastructure/db/migrations');
    const db = openTestDb();
    await db.execAsync('PRAGMA foreign_keys = ON;');
    // Database as the previous app version left it (schema v2).
    await db.execAsync('CREATE TABLE metadata (key TEXT PRIMARY KEY, value TEXT);');
    for (const m of migrations.filter((x) => x.version <= 2)) await m.up(db);
    await db.runAsync("INSERT OR REPLACE INTO metadata (key, value) VALUES ('db_version', '2')");
    const t = '2026-01-01T10:00:00.000Z';
    await db.runAsync("INSERT INTO users VALUES ('u1', NULL, 'Offline User', '', '', ?, ?, NULL, NULL, 'synced')", [t, t]);
    await db.runAsync("INSERT INTO training_plans VALUES ('p1', NULL, 'u1', 'Push', ?, ?, NULL, NULL, 'synced')", [t, t]);
    await db.runAsync("INSERT INTO exercises VALUES ('e1', NULL, 'p1', 'u1', 'Bank', 3, ?, ?, NULL, NULL, 'synced')", [t, t]);
    await db.runAsync("INSERT INTO training_plan_exercises VALUES ('m1', 'p1', 'e1', ?)", [t]);
    await db.runAsync("INSERT INTO workouts VALUES ('w1', NULL, 'p1', 'u1', ?, NULL, ?, ?, NULL, NULL, 'synced')", [t, t, t]);
    await db.runAsync("INSERT INTO exercise_sets VALUES ('s1', NULL, 'w1', 'e1', 1, 8, 60, ?, ?, NULL, NULL, 'synced')", [t, t]);

    await runMigrations(db);

    expect((await db.getFirstAsync("SELECT value FROM metadata WHERE key = 'db_version'")).value).toBe('3');
    expect(await db.getAllAsync('SELECT id FROM exercise_sets')).toEqual([{ id: 's1' }]);
    expect(await db.getFirstAsync('SELECT name, sets FROM exercises')).toEqual({ name: 'Bank', sets: 3 });
    expect(await db.getFirstAsync('SELECT updatedAt, deletedAt, syncStatus FROM training_plan_exercises')).toEqual({
      updatedAt: t,
      deletedAt: null,
      syncStatus: 'pending',
    });
    await db.runAsync(
      "INSERT INTO exercises (id, trainingPlanId, userId, name, createdAt, updatedAt, syncStatus) VALUES ('e2', NULL, 'u1', 'Zug', ?, ?, 'synced')",
      [t, t],
    );
    expect(db.raw.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    // Foreign keys from sets to exercises still work after the table rebuild.
    await expect(
      db.runAsync("INSERT INTO exercise_sets VALUES ('s2', NULL, 'w1', 'nope', 1, 8, 60, ?, ?, NULL, NULL, 'synced')", [t, t]),
    ).rejects.toThrow();
  });
});

(E2E_URL ? describe : describe.skip)('sync against the backend', () => {
  jest.setTimeout(30000);
  const mail = `e2e-${Date.now()}@example.com`;
  const password = 'secret12';

  it('takes over offline data, syncs both ways, keeps the cache on 401 and wipes on logout', async () => {
    const A = loadDevice();
    const dbA = await A.connection.getDb();

    // Data from the old offline-only app version.
    const t = '2026-01-01T10:00:00.000Z';
    await dbA.runAsync("INSERT INTO users VALUES ('legacy', NULL, 'Offline User', '', '', ?, ?, NULL, NULL, 'synced')", [t, t]);
    const plan = await A.plans.create({ userId: 'legacy', name: 'Push' });
    const bench = await A.exercises.create({ userId: 'legacy', trainingPlanId: plan.id, name: 'Bankdrücken', sets: 3 });
    const wo = await A.workouts.start({ userId: 'legacy', trainingPlanId: plan.id });
    await A.workouts.logSet({ workoutId: wo.id, exerciseId: bench.id, setNumber: 1, reps: 8, weight: 60 });
    await dbA.runAsync("UPDATE training_plans SET syncStatus = 'synced'"); // old app marked everything synced

    const user = await A.session.signup({ name: 'E2E', mail, password });
    await A.sync.syncNow();
    expect(A.sync.getSyncStatus().lastError).toBeNull();
    expect(await A.sync.countPendingChanges()).toBe(0);
    expect((await A.plans.listByUser(user.id)).map((p) => p.name)).toEqual(['Push']);

    // Second device, same account: gets everything from the server.
    const B = loadDevice();
    await B.session.login({ mail, password });
    await B.sync.syncNow();
    expect(B.sync.getSyncStatus().lastError).toBeNull();
    const plansB = await B.plans.listByUser(user.id);
    expect(plansB.map((p) => p.id)).toEqual([plan.id]);
    expect((await B.exercises.listForPlan({ userId: user.id, trainingPlanId: plan.id })).map((e) => e.name)).toEqual([
      'Bankdrücken',
    ]);
    const historyB = await B.workouts.listHistory({ userId: user.id, trainingPlanId: plan.id });
    expect(historyB[0].exercises[0].exerciseSets).toEqual([expect.objectContaining({ reps: 8, weight: 60 })]);

    // Changes on both sides meet in the middle.
    const squat = await B.exercises.create({ userId: user.id, trainingPlanId: plan.id, name: 'Kniebeuge', sets: 5 });
    await A.workouts.logSet({ workoutId: wo.id, exerciseId: bench.id, setNumber: 2, reps: 6, weight: 65 });
    await A.sync.syncNow();
    await B.sync.syncNow();
    await A.sync.syncNow();
    expect((await A.exercises.listForPlan({ userId: user.id, trainingPlanId: plan.id })).map((e) => e.id).sort()).toEqual(
      [bench.id, squat.id].sort(),
    );
    const sets = (await B.workouts.listHistory({ userId: user.id, trainingPlanId: plan.id }))[0].exercises[0].exerciseSets;
    expect(sets.map((s) => s.weight)).toEqual([60, 65]);

    // Deletion syncs too.
    await B.exercises.softDelete(squat.id);
    await B.sync.syncNow();
    await A.sync.syncNow();
    expect((await A.exercises.listForPlan({ userId: user.id, trainingPlanId: plan.id })).map((e) => e.id)).toEqual([bench.id]);

    // Expired/invalid token: back to login, unsynced data stays on the device.
    await A.plans.create({ userId: user.id, name: 'Offline geplant' });
    await A.tokenStorage.writeSecret('auth.token', 'kaputt');
    await A.session.restoreSession();
    await A.sync.syncNow();
    expect(A.session.getSession()).toEqual(expect.objectContaining({ status: 'signedOut', expired: true }));
    expect(await A.sync.countPendingChanges()).toBe(1);
    await A.session.login({ mail, password });
    await A.sync.syncNow();
    expect(await A.sync.countPendingChanges()).toBe(0);
    await B.sync.syncNow();
    expect((await B.plans.listByUser(user.id)).map((p) => p.name).sort()).toEqual(['Offline geplant', 'Push']);

    // Logout clears the cache.
    await A.session.logout();
    expect(await dbA.getAllAsync('SELECT id FROM training_plans')).toEqual([]);
    expect(await dbA.getAllAsync('SELECT id FROM users')).toEqual([]);
  });
});
