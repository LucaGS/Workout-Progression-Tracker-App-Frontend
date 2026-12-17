import { Router } from 'express';
import { query } from '../db';
import { wrap, badRequest, notFound, checkUuidParams, isUuid, toInt, toNum } from '../util';

const router = Router();
router.param('workoutId', (req, res, next) => checkUuidParams(req, res, next));

const WORKOUT_COLS = `w.id, w.training_plan_id AS "trainingPlanId", w.started_at AS "startedAt",
  w.completed_at AS "completedAt", w.created_at AS "createdAt", w.updated_at AS "updatedAt"`;
const SET_COLS = `s.id, s.workout_id AS "workoutId", s.exercise_id AS "exerciseId",
  s.set_number AS "setNumber", s.reps, s.weight, s.created_at AS "createdAt"`;

const loadWorkout = async (userId: string, workoutId: string | string[]) => {
  const { rows } = await query(
    `SELECT ${WORKOUT_COLS} FROM workouts w WHERE w.id = $1 AND w.user_id = $2 AND w.deleted_at IS NULL`,
    [workoutId, userId],
  );
  if (!rows[0]) throw notFound('Workout nicht gefunden');
  return rows[0];
};

// GET /api/workouts?trainingPlanId=...
router.get('/', wrap(async (req, res) => {
  const { trainingPlanId } = req.query;
  if (trainingPlanId !== undefined && !isUuid(trainingPlanId)) throw badRequest('trainingPlanId muss eine UUID sein');
  const { rows } = await query(
    `SELECT ${WORKOUT_COLS},
       (SELECT count(*)::int FROM exercise_sets s WHERE s.workout_id = w.id AND s.deleted_at IS NULL) AS "setCount"
     FROM workouts w
     WHERE w.user_id = $1 AND w.deleted_at IS NULL AND ($2::uuid IS NULL OR w.training_plan_id = $2)
     ORDER BY w.started_at DESC`,
    [req.userId, trainingPlanId || null],
  );
  res.json(rows);
}));

// Start a workout
router.post('/', wrap(async (req, res) => {
  const { id, trainingPlanId, startedAt } = req.body || {};
  if (!isUuid(trainingPlanId)) throw badRequest('trainingPlanId (UUID) ist erforderlich');
  if (id !== undefined && !isUuid(id)) throw badRequest('id muss eine UUID sein');
  const plan = await query(
    'SELECT 1 FROM training_plans WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL',
    [trainingPlanId, req.userId],
  );
  if (!plan.rowCount) throw notFound('Trainingsplan nicht gefunden');
  const { rows } = await query(
    `INSERT INTO workouts AS w (id, user_id, training_plan_id, started_at)
     VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, COALESCE($4::timestamptz, now()))
     RETURNING ${WORKOUT_COLS}`,
    [id || null, req.userId, trainingPlanId, startedAt || null],
  );
  res.status(201).json(rows[0]);
}));

// Workout including its sets
router.get('/:workoutId', wrap(async (req, res) => {
  const workout = await loadWorkout(req.userId, req.params.workoutId);
  const { rows } = await query(
    `SELECT ${SET_COLS}, e.name AS "exerciseName" FROM exercise_sets s
     JOIN exercises e ON e.id = s.exercise_id
     WHERE s.workout_id = $1 AND s.deleted_at IS NULL
     ORDER BY s.created_at, s.set_number`,
    [workout.id],
  );
  res.json({ ...workout, sets: rows });
}));

router.post('/:workoutId/complete', wrap(async (req, res) => {
  await loadWorkout(req.userId, req.params.workoutId);
  const { rows } = await query(
    `UPDATE workouts w SET completed_at = COALESCE($1::timestamptz, now()), updated_at = now()
     WHERE w.id = $2 RETURNING ${WORKOUT_COLS}`,
    [(req.body && req.body.completedAt) || null, req.params.workoutId],
  );
  res.json(rows[0]);
}));

router.delete('/:workoutId', wrap(async (req, res) => {
  const { rowCount } = await query(
    `UPDATE workouts SET deleted_at = now(), updated_at = now()
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
    [req.params.workoutId, req.userId],
  );
  if (!rowCount) throw notFound('Workout nicht gefunden');
  res.status(204).end();
}));

// Log a set
router.post('/:workoutId/sets', wrap(async (req, res) => {
  const { id, exerciseId, setNumber, reps, weight } = req.body || {};
  if (!isUuid(exerciseId)) throw badRequest('exerciseId (UUID) ist erforderlich');
  if (id !== undefined && !isUuid(id)) throw badRequest('id muss eine UUID sein');
  if (setNumber === undefined) throw badRequest('setNumber ist erforderlich');
  await loadWorkout(req.userId, req.params.workoutId);
  const ex = await query(
    'SELECT 1 FROM exercises WHERE id = $1 AND user_id = $2',
    [exerciseId, req.userId],
  );
  if (!ex.rowCount) throw notFound('Uebung nicht gefunden');
  const { rows } = await query(
    `INSERT INTO exercise_sets AS s (id, workout_id, exercise_id, set_number, reps, weight)
     VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6)
     RETURNING ${SET_COLS}`,
    [id || null, req.params.workoutId, exerciseId, toInt(setNumber), Math.max(0, toInt(reps)), Math.max(0, toNum(weight))],
  );
  res.status(201).json(rows[0]);
}));

router.delete('/:workoutId/sets/:setId', checkUuidParams, wrap(async (req, res) => {
  await loadWorkout(req.userId, req.params.workoutId);
  const { rowCount } = await query(
    `UPDATE exercise_sets SET deleted_at = now(), updated_at = now()
     WHERE id = $1 AND workout_id = $2 AND deleted_at IS NULL`,
    [req.params.setId, req.params.workoutId],
  );
  if (!rowCount) throw notFound('Satz nicht gefunden');
  res.status(204).end();
}));

export default router;
