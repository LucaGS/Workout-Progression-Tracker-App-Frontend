const express = require('express');
const { query } = require('../db');
const { wrap, badRequest, notFound, checkUuidParams, toInt } = require('../util');

const EXERCISE_COLS = `e.id, e.name, e.sets, e.created_at AS "createdAt", e.updated_at AS "updatedAt"`;

const router = express.Router();
router.param('exerciseId', (req, res, next) => checkUuidParams(req, res, next));

router.get('/', wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT ${EXERCISE_COLS} FROM exercises e WHERE e.user_id = $1 AND e.deleted_at IS NULL ORDER BY e.name`,
    [req.userId],
  );
  res.json(rows);
}));

router.patch('/:exerciseId', wrap(async (req, res) => {
  const { name, sets } = req.body || {};
  if (name === undefined && sets === undefined) throw badRequest('name oder sets angeben');
  const { rows } = await query(
    `UPDATE exercises e SET
       name = COALESCE($1, e.name),
       sets = COALESCE($2, e.sets),
       updated_at = now()
     WHERE e.id = $3 AND e.user_id = $4 AND e.deleted_at IS NULL
     RETURNING ${EXERCISE_COLS}`,
    [
      name !== undefined ? String(name).trim() : null,
      sets !== undefined ? Math.max(0, toInt(sets)) : null,
      req.params.exerciseId,
      req.userId,
    ],
  );
  if (!rows[0]) throw notFound('Uebung nicht gefunden');
  res.json(rows[0]);
}));

router.delete('/:exerciseId', wrap(async (req, res) => {
  const { rowCount } = await query(
    `UPDATE exercises SET deleted_at = now(), updated_at = now()
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
    [req.params.exerciseId, req.userId],
  );
  if (!rowCount) throw notFound('Uebung nicht gefunden');
  res.status(204).end();
}));

// All logged sets of an exercise, newest workout first
router.get('/:exerciseId/history', wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT s.id, s.workout_id AS "workoutId", s.set_number AS "setNumber", s.reps, s.weight,
            w.started_at AS "workoutStartedAt", s.created_at AS "createdAt"
     FROM exercise_sets s
     JOIN workouts w ON w.id = s.workout_id AND w.deleted_at IS NULL
     WHERE s.exercise_id = $1 AND w.user_id = $2 AND s.deleted_at IS NULL
     ORDER BY w.started_at DESC, s.set_number`,
    [req.params.exerciseId, req.userId],
  );
  res.json(rows);
}));

module.exports = router;
module.exports.EXERCISE_COLS = EXERCISE_COLS;
