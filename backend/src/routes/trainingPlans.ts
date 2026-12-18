import { Router } from 'express';
import { query } from '../db';
import { wrap, badRequest, notFound, checkUuidParams, isUuid, toInt } from '../util';
import { EXERCISE_COLS } from './exercises';

const router = Router();

const PLAN_COLS = `p.id, p.name, p.created_at AS "createdAt", p.updated_at AS "updatedAt"`;

const loadPlan = async (userId: string, planId: string | string[]) => {
  const { rows } = await query(
    `SELECT ${PLAN_COLS} FROM training_plans p WHERE p.id = $1 AND p.user_id = $2 AND p.deleted_at IS NULL`,
    [planId, userId],
  );
  if (!rows[0]) throw notFound('Trainingsplan nicht gefunden');
  return rows[0];
};

router.param('planId', (req, res, next) => checkUuidParams(req, res, next));
router.param('exerciseId', (req, res, next) => checkUuidParams(req, res, next));

router.get('/', wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT ${PLAN_COLS},
       (SELECT count(*)::int FROM training_plan_exercises tpe
          JOIN exercises e ON e.id = tpe.exercise_id AND e.deleted_at IS NULL
         WHERE tpe.training_plan_id = p.id AND tpe.deleted_at IS NULL) AS "exerciseCount"
     FROM training_plans p
     WHERE p.user_id = $1 AND p.deleted_at IS NULL
     ORDER BY p.created_at DESC`,
    [req.userId],
  );
  res.json(rows);
}));

router.post('/', wrap(async (req, res) => {
  const { id, name } = req.body || {};
  if (!name || !String(name).trim()) throw badRequest('name ist erforderlich');
  if (id !== undefined && !isUuid(id)) throw badRequest('id muss eine UUID sein');
  const { rows } = await query(
    `INSERT INTO training_plans AS p (id, user_id, name)
     VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3)
     RETURNING ${PLAN_COLS}`,
    [id || null, req.userId, String(name).trim()],
  );
  res.status(201).json(rows[0]);
}));

router.get('/:planId', wrap(async (req, res) => {
  res.json(await loadPlan(req.userId, req.params.planId));
}));

router.patch('/:planId', wrap(async (req, res) => {
  const { name } = req.body || {};
  if (!name || !String(name).trim()) throw badRequest('name ist erforderlich');
  await loadPlan(req.userId, req.params.planId);
  const { rows } = await query(
    `UPDATE training_plans p SET name = $1, updated_at = now() WHERE p.id = $2 RETURNING ${PLAN_COLS}`,
    [String(name).trim(), req.params.planId],
  );
  res.json(rows[0]);
}));

router.delete('/:planId', wrap(async (req, res) => {
  const { rowCount } = await query(
    `UPDATE training_plans SET deleted_at = now(), updated_at = now()
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
    [req.params.planId, req.userId],
  );
  if (!rowCount) throw notFound('Trainingsplan nicht gefunden');
  res.status(204).end();
}));

// Exercises within a plan
router.get('/:planId/exercises', wrap(async (req, res) => {
  await loadPlan(req.userId, req.params.planId);
  const { rows } = await query(
    `SELECT ${EXERCISE_COLS} FROM exercises e
     JOIN training_plan_exercises tpe ON tpe.exercise_id = e.id
     WHERE tpe.training_plan_id = $1 AND tpe.deleted_at IS NULL AND e.deleted_at IS NULL
     ORDER BY tpe.created_at`,
    [req.params.planId],
  );
  res.json(rows);
}));

// Exercises of the user that are not yet part of the plan
router.get('/:planId/exercises/available', wrap(async (req, res) => {
  await loadPlan(req.userId, req.params.planId);
  const { rows } = await query(
    `SELECT ${EXERCISE_COLS} FROM exercises e
     WHERE e.user_id = $1 AND e.deleted_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM training_plan_exercises tpe
                        WHERE tpe.training_plan_id = $2 AND tpe.exercise_id = e.id AND tpe.deleted_at IS NULL)
     ORDER BY e.name`,
    [req.userId, req.params.planId],
  );
  res.json(rows);
}));

// Create a new exercise and add it to the plan
router.post('/:planId/exercises', wrap(async (req, res) => {
  const { id, name, sets } = req.body || {};
  if (!name || !String(name).trim()) throw badRequest('name ist erforderlich');
  if (id !== undefined && !isUuid(id)) throw badRequest('id muss eine UUID sein');
  await loadPlan(req.userId, req.params.planId);
  const { rows } = await query(
    `WITH ins AS (
       INSERT INTO exercises (id, user_id, name, sets)
       VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4)
       RETURNING *
     ), link AS (
       INSERT INTO training_plan_exercises (training_plan_id, exercise_id)
       SELECT $5, id FROM ins
     )
     SELECT ${EXERCISE_COLS} FROM ins e`,
    [id || null, req.userId, String(name).trim(), Math.max(0, toInt(sets)), req.params.planId],
  );
  res.status(201).json(rows[0]);
}));

// Add an existing exercise to the plan
router.put('/:planId/exercises/:exerciseId', wrap(async (req, res) => {
  await loadPlan(req.userId, req.params.planId);
  const ex = await query(
    'SELECT 1 FROM exercises WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL',
    [req.params.exerciseId, req.userId],
  );
  if (!ex.rowCount) throw notFound('Uebung nicht gefunden');
  await query(
    `INSERT INTO training_plan_exercises (training_plan_id, exercise_id) VALUES ($1, $2)
     ON CONFLICT (training_plan_id, exercise_id)
     DO UPDATE SET deleted_at = NULL, updated_at = now() WHERE training_plan_exercises.deleted_at IS NOT NULL`,
    [req.params.planId, req.params.exerciseId],
  );
  res.status(204).end();
}));

// Remove an exercise from the plan (exercise itself is kept)
router.delete('/:planId/exercises/:exerciseId', wrap(async (req, res) => {
  await loadPlan(req.userId, req.params.planId);
  await query(
    `UPDATE training_plan_exercises SET deleted_at = now(), updated_at = now()
     WHERE training_plan_id = $1 AND exercise_id = $2 AND deleted_at IS NULL`,
    [req.params.planId, req.params.exerciseId],
  );
  res.status(204).end();
}));

export default router;
