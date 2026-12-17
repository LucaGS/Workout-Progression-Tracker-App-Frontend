import { Router } from 'express';
import type { PoolClient } from 'pg';
import { pool } from '../db';
import { wrap, badRequest, isUuid, toInt, toNum } from '../util';

// Delta sync for the app's local SQLite cache.
//
// POST /api/sync/push  sends locally changed rows (full row state, incl. deletedAt).
//                      Conflicts are resolved last-write-wins on updatedAt.
// GET  /api/sync/pull  returns every row of the user with rev > since, incl. soft-deleted ones,
//                      plus the new cursor. rev is a server-side counter, so device clocks
//                      never decide what a client has already seen.

const router = Router();

const MAX_ROWS_PER_PUSH = 2000;

type Row = Record<string, unknown>;
type Rejected = { type: string; id: string; reason: string };

const ts = (v: unknown): string | null => {
  if (v === null || v === undefined || v === '') return null;
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

const list = (v: unknown): Row[] => (Array.isArray(v) ? (v as Row[]) : []);

const pushPlan = async (c: PoolClient, userId: string, r: Row) => {
  if (!isUuid(r.id) || !r.name) return 'ungueltige Daten';
  const updatedAt = ts(r.updatedAt);
  if (!updatedAt) return 'updatedAt fehlt';
  const res = await c.query(
    `INSERT INTO training_plans AS t (id, user_id, name, created_at, updated_at, deleted_at)
     VALUES ($1, $2, $3, COALESCE($4::timestamptz, now()), $5, $6)
     ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, updated_at = EXCLUDED.updated_at,
       deleted_at = EXCLUDED.deleted_at
     WHERE t.user_id = EXCLUDED.user_id AND EXCLUDED.updated_at >= t.updated_at`,
    [r.id, userId, String(r.name).trim(), ts(r.createdAt), updatedAt, ts(r.deletedAt)],
  );
  if (res.rowCount) return null;
  const owner = await c.query('SELECT user_id FROM training_plans WHERE id = $1', [r.id]);
  return owner.rows[0]?.user_id === userId ? null : 'gehoert einem anderen Nutzer';
};

const pushExercise = async (c: PoolClient, userId: string, r: Row) => {
  if (!isUuid(r.id) || !r.name) return 'ungueltige Daten';
  const updatedAt = ts(r.updatedAt);
  if (!updatedAt) return 'updatedAt fehlt';
  const res = await c.query(
    `INSERT INTO exercises AS t (id, user_id, name, sets, created_at, updated_at, deleted_at)
     VALUES ($1, $2, $3, $4, COALESCE($5::timestamptz, now()), $6, $7)
     ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, sets = EXCLUDED.sets,
       updated_at = EXCLUDED.updated_at, deleted_at = EXCLUDED.deleted_at
     WHERE t.user_id = EXCLUDED.user_id AND EXCLUDED.updated_at >= t.updated_at`,
    [r.id, userId, String(r.name).trim(), Math.max(0, toInt(r.sets)), ts(r.createdAt), updatedAt, ts(r.deletedAt)],
  );
  if (res.rowCount) return null;
  const owner = await c.query('SELECT user_id FROM exercises WHERE id = $1', [r.id]);
  return owner.rows[0]?.user_id === userId ? null : 'gehoert einem anderen Nutzer';
};

const pushPlanExercise = async (c: PoolClient, userId: string, r: Row) => {
  if (!isUuid(r.trainingPlanId) || !isUuid(r.exerciseId)) return 'ungueltige Daten';
  const updatedAt = ts(r.updatedAt);
  if (!updatedAt) return 'updatedAt fehlt';
  const owned = await c.query(
    `SELECT (SELECT count(*) FROM training_plans WHERE id = $1 AND user_id = $3)
          + (SELECT count(*) FROM exercises WHERE id = $2 AND user_id = $3) AS n`,
    [r.trainingPlanId, r.exerciseId, userId],
  );
  if (Number(owned.rows[0].n) !== 2) return 'Plan oder Uebung nicht gefunden';
  await c.query(
    `INSERT INTO training_plan_exercises AS t (training_plan_id, exercise_id, created_at, updated_at, deleted_at)
     VALUES ($1, $2, COALESCE($3::timestamptz, now()), $4, $5)
     ON CONFLICT (training_plan_id, exercise_id) DO UPDATE SET updated_at = EXCLUDED.updated_at,
       deleted_at = EXCLUDED.deleted_at
     WHERE EXCLUDED.updated_at >= t.updated_at`,
    [r.trainingPlanId, r.exerciseId, ts(r.createdAt), updatedAt, ts(r.deletedAt)],
  );
  return null;
};

const pushWorkout = async (c: PoolClient, userId: string, r: Row) => {
  if (!isUuid(r.id) || !isUuid(r.trainingPlanId)) return 'ungueltige Daten';
  const updatedAt = ts(r.updatedAt);
  if (!updatedAt) return 'updatedAt fehlt';
  const plan = await c.query('SELECT 1 FROM training_plans WHERE id = $1 AND user_id = $2', [r.trainingPlanId, userId]);
  if (!plan.rowCount) return 'Trainingsplan nicht gefunden';
  const res = await c.query(
    `INSERT INTO workouts AS t (id, user_id, training_plan_id, started_at, completed_at, created_at, updated_at, deleted_at)
     VALUES ($1, $2, $3, COALESCE($4::timestamptz, now()), $5, COALESCE($6::timestamptz, now()), $7, $8)
     ON CONFLICT (id) DO UPDATE SET started_at = EXCLUDED.started_at, completed_at = EXCLUDED.completed_at,
       updated_at = EXCLUDED.updated_at, deleted_at = EXCLUDED.deleted_at
     WHERE t.user_id = EXCLUDED.user_id AND EXCLUDED.updated_at >= t.updated_at`,
    [r.id, userId, r.trainingPlanId, ts(r.startedAt), ts(r.completedAt), ts(r.createdAt), updatedAt, ts(r.deletedAt)],
  );
  if (res.rowCount) return null;
  const owner = await c.query('SELECT user_id FROM workouts WHERE id = $1', [r.id]);
  return owner.rows[0]?.user_id === userId ? null : 'gehoert einem anderen Nutzer';
};

const pushSet = async (c: PoolClient, userId: string, r: Row) => {
  if (!isUuid(r.id) || !isUuid(r.workoutId) || !isUuid(r.exerciseId)) return 'ungueltige Daten';
  const updatedAt = ts(r.updatedAt);
  if (!updatedAt) return 'updatedAt fehlt';
  const owned = await c.query(
    `SELECT (SELECT count(*) FROM workouts WHERE id = $1 AND user_id = $3)
          + (SELECT count(*) FROM exercises WHERE id = $2 AND user_id = $3) AS n`,
    [r.workoutId, r.exerciseId, userId],
  );
  if (Number(owned.rows[0].n) !== 2) return 'Workout oder Uebung nicht gefunden';
  const res = await c.query(
    `INSERT INTO exercise_sets AS t (id, workout_id, exercise_id, set_number, reps, weight, created_at, updated_at, deleted_at)
     VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7::timestamptz, now()), $8, $9)
     ON CONFLICT (id) DO UPDATE SET set_number = EXCLUDED.set_number, reps = EXCLUDED.reps,
       weight = EXCLUDED.weight, updated_at = EXCLUDED.updated_at, deleted_at = EXCLUDED.deleted_at
     WHERE t.workout_id = EXCLUDED.workout_id AND EXCLUDED.updated_at >= t.updated_at`,
    [
      r.id, r.workoutId, r.exerciseId, toInt(r.setNumber), Math.max(0, toInt(r.reps)),
      Math.max(0, toNum(r.weight)), ts(r.createdAt), updatedAt, ts(r.deletedAt),
    ],
  );
  if (res.rowCount) return null;
  const owner = await c.query('SELECT workout_id FROM exercise_sets WHERE id = $1', [r.id]);
  return owner.rows[0]?.workout_id === r.workoutId ? null : 'gehoert einem anderen Workout';
};

// Parents first, so children in the same push find them.
const STEPS: Array<[string, string, (c: PoolClient, userId: string, r: Row) => Promise<string | null>]> = [
  ['trainingPlans', 'training_plan', pushPlan],
  ['exercises', 'exercise', pushExercise],
  ['planExercises', 'plan_exercise', pushPlanExercise],
  ['workouts', 'workout', pushWorkout],
  ['exerciseSets', 'exercise_set', pushSet],
];

router.post('/push', wrap(async (req, res) => {
  const body = req.body || {};
  const total = STEPS.reduce((n, [key]) => n + list(body[key]).length, 0);
  if (total > MAX_ROWS_PER_PUSH) throw badRequest(`Maximal ${MAX_ROWS_PER_PUSH} Zeilen pro Push`);

  const rejected: Rejected[] = [];
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // One push per user at a time; pull takes the shared variant, so it never sees half a push
    // (otherwise a pull could advance its cursor past revs of a push that commits later).
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [req.userId]);
    for (const [key, type, apply] of STEPS) {
      for (const row of list(body[key])) {
        await client.query('SAVEPOINT row');
        try {
          const reason = await apply(client, req.userId, row);
          await client.query('RELEASE SAVEPOINT row');
          if (reason) {
            rejected.push({ type, id: String(row.id ?? `${row.trainingPlanId}:${row.exerciseId}`), reason });
          }
        } catch (err) {
          await client.query('ROLLBACK TO SAVEPOINT row');
          console.error('sync push row failed', type, err);
          rejected.push({ type, id: String(row.id ?? `${row.trainingPlanId}:${row.exerciseId}`), reason: 'Fehler beim Speichern' });
        }
      }
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
  res.json({ ok: true, received: total, rejected });
}));

router.get('/pull', wrap(async (req, res) => {
  const sinceRaw = req.query.since ?? '0';
  if (!/^\d+$/.test(String(sinceRaw))) throw badRequest('since muss eine Zahl sein');
  const since = String(sinceRaw);
  const u = req.userId;

  const client = await pool.connect();
  const run = (sql: string) => client.query(sql, [u, since]);
  let results;
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock_shared(hashtext($1))', [u]);
    results = [
      await run(
        `SELECT id, name, created_at AS "createdAt", updated_at AS "updatedAt", deleted_at AS "deletedAt", rev
         FROM training_plans WHERE user_id = $1 AND rev > $2 ORDER BY rev`,
      ),
      await run(
        `SELECT id, name, sets, created_at AS "createdAt", updated_at AS "updatedAt", deleted_at AS "deletedAt", rev
         FROM exercises WHERE user_id = $1 AND rev > $2 ORDER BY rev`,
      ),
      await run(
        `SELECT tpe.training_plan_id AS "trainingPlanId", tpe.exercise_id AS "exerciseId",
                tpe.created_at AS "createdAt", tpe.updated_at AS "updatedAt", tpe.deleted_at AS "deletedAt", tpe.rev
         FROM training_plan_exercises tpe
         JOIN training_plans p ON p.id = tpe.training_plan_id AND p.user_id = $1
         WHERE tpe.rev > $2 ORDER BY tpe.rev`,
      ),
      await run(
        `SELECT id, training_plan_id AS "trainingPlanId", started_at AS "startedAt", completed_at AS "completedAt",
                created_at AS "createdAt", updated_at AS "updatedAt", deleted_at AS "deletedAt", rev
         FROM workouts WHERE user_id = $1 AND rev > $2 ORDER BY rev`,
      ),
      await run(
        `SELECT s.id, s.workout_id AS "workoutId", s.exercise_id AS "exerciseId", s.set_number AS "setNumber",
                s.reps, s.weight, s.created_at AS "createdAt", s.updated_at AS "updatedAt", s.deleted_at AS "deletedAt", s.rev
         FROM exercise_sets s
         JOIN workouts w ON w.id = s.workout_id AND w.user_id = $1
         WHERE s.rev > $2 ORDER BY s.rev`,
      ),
    ];
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
  const [plans, exercises, planExercises, workouts, sets] = results;

  let cursor = BigInt(since);
  const strip = (rows: Row[]) =>
    rows.map(({ rev, ...rest }) => {
      const r = BigInt(String(rev));
      if (r > cursor) cursor = r;
      return rest;
    });

  const body = {
    trainingPlans: strip(plans.rows),
    exercises: strip(exercises.rows),
    planExercises: strip(planExercises.rows),
    workouts: strip(workouts.rows),
    exerciseSets: strip(sets.rows),
  };
  res.json({ ...body, cursor: cursor.toString() });
}));

export default router;
