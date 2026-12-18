/* eslint-disable global-require */
// The progress use cases against a real (in-memory) SQLite database.
jest.mock('uuid', () => ({ v4: () => require('crypto').randomUUID() }));

jest.mock('../src/infrastructure/db/connection', () => {
  const { openTestDb } = require('./helpers/sqliteAdapter');
  const { runMigrations } = require('../src/infrastructure/db/migrations');
  let init = null;
  return {
    getDb: () => {
      if (!init) {
        init = (async () => {
          const d = openTestDb();
          await d.execAsync('PRAGMA foreign_keys = ON;');
          await runMigrations(d);
          return d;
        })();
      }
      return init;
    },
  };
});

const { getDb } = require('../src/infrastructure/db/connection');
const { makeTrainingPlanRepository } = require('../src/data/repositories/trainingPlanRepository');
const { makeExerciseRepository } = require('../src/data/repositories/exerciseRepository');
const { makeWorkoutRepository } = require('../src/data/repositories/workoutRepository');
const {
  makeGetExerciseProgress,
  makeGetProgressOverview,
  makeGetWorkoutSummary,
  makeFinishWorkout,
} = require('../src/domain/usecases/progress');

describe('progress use cases on SQLite', () => {
  const plans = makeTrainingPlanRepository();
  const exercises = makeExerciseRepository();
  const workouts = makeWorkoutRepository();
  let bench;
  let w1;
  let w2;

  beforeAll(async () => {
    const db = await getDb();
    const t = '2026-12-01T10:00:00.000Z';
    await db.runAsync("INSERT INTO users (id, name, createdAt, updatedAt, syncStatus) VALUES ('u1', 'U', ?, ?, 'synced')", [t, t]);
    const plan = await plans.create({ userId: 'u1', name: 'Push' });
    bench = await exercises.create({ userId: 'u1', trainingPlanId: plan.id, name: 'Bankdrücken', sets: 2 });
    w1 = await workouts.start({ userId: 'u1', trainingPlanId: plan.id });
    await db.runAsync('UPDATE workouts SET startedAt = ? WHERE id = ?', ['2026-12-01T10:00:00.000Z', w1.id]);
    await workouts.logSet({ workoutId: w1.id, exerciseId: bench.id, setNumber: 1, reps: 8, weight: 80 });
    await workouts.logSet({ workoutId: w1.id, exerciseId: bench.id, setNumber: 2, reps: 8, weight: 80 });
    w2 = await workouts.start({ userId: 'u1', trainingPlanId: plan.id });
    await db.runAsync('UPDATE workouts SET startedAt = ? WHERE id = ?', ['2026-12-15T10:00:00.000Z', w2.id]);
    await workouts.logSet({ workoutId: w2.id, exerciseId: bench.id, setNumber: 1, reps: 6, weight: 85 });
  });

  it('lists set rows with workout dates', async () => {
    const rows = await workouts.listSetRows({ userId: 'u1', exerciseId: bench.id });
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ exerciseName: 'Bankdrücken', workoutId: w1.id, reps: 8, weight: 80 });
    expect(await workouts.listSetRows({ userId: 'other' })).toEqual([]);
  });

  it('analyzes one exercise, optionally without the running workout', async () => {
    const get = makeGetExerciseProgress(workouts);
    const all = await get.execute({ userId: 'u1', exerciseId: bench.id });
    expect(all.totalSessions).toBe(2);
    expect(all.latest.records[0]).toMatchObject({ type: 'weight', value: 85 });
    const before = await get.execute({ userId: 'u1', exerciseId: bench.id, excludeWorkoutId: w2.id });
    expect(before.totalSessions).toBe(1);
    expect(before.bests.weight.value).toBe(80);
  });

  it('builds the overview and a workout summary', async () => {
    const overview = await makeGetProgressOverview(workouts).execute({ userId: 'u1', now: new Date('2026-12-18T12:00:00Z') });
    expect(overview.totalWorkouts).toBe(2);
    expect(overview.byExercise[bench.id].bests.weight.value).toBe(85);
    const summary = await makeGetWorkoutSummary(workouts).execute({ userId: 'u1', workoutId: w2.id });
    expect(summary.records.map((r) => r.type)).toEqual(['weight']);
  });

  it('marks a workout as finished and pending for sync', async () => {
    await makeFinishWorkout(workouts).execute({ workoutId: w2.id });
    const db = await getDb();
    const row = await db.getFirstAsync('SELECT completedAt, syncStatus FROM workouts WHERE id = ?', [w2.id]);
    expect(row.completedAt).toBeTruthy();
    expect(row.syncStatus).toBe('pending');
  });
});
