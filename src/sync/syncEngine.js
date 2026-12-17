import { getDb } from '../infrastructure/db/connection';
import { apiRequest, ApiError, isNetworkError } from '../services/api';
import { getToken, getCurrentUserId, getSession, handleUnauthorized, refreshTokenIfNeeded } from '../services/session';
import { getSyncValue, setSyncValue, CURSOR_KEY } from '../data/repositories/accountRepository';
import { isOnline } from '../services/network';
import { nowIsoString } from '../utils/dates';
import { notifyRemoteChange } from './changes';

// Rows are "dirty" until the server has confirmed them. 'error' = rejected by the server,
// retried once per sync run so it never blocks the queue.
const DIRTY = "syncStatus NOT IN ('synced', 'error')";
const BATCH = 300;
const MAX_PUSH_ROUNDS = 20;

// Push order matters: parents before children.
const ENTITIES = [
  {
    key: 'trainingPlans',
    table: 'training_plans',
    select: 'id, name, createdAt, updatedAt, deletedAt',
    match: ['id'],
  },
  {
    key: 'exercises',
    table: 'exercises',
    select: 'id, name, sets, createdAt, updatedAt, deletedAt',
    match: ['id'],
  },
  {
    key: 'planExercises',
    table: 'training_plan_exercises',
    select: 'trainingPlanId, exerciseId, createdAt, updatedAt, deletedAt',
    match: ['trainingPlanId', 'exerciseId'],
    noLastSynced: true,
  },
  {
    key: 'workouts',
    table: 'workouts',
    select: 'id, trainingPlanId, startedAt, completedAt, createdAt, updatedAt, deletedAt',
    match: ['id'],
  },
  {
    key: 'exerciseSets',
    table: 'exercise_sets',
    select: 'id, workoutId, exerciseId, setNumber, reps, weight, createdAt, updatedAt, deletedAt',
    match: ['id'],
  },
];

const REJECT_TYPES = {
  training_plan: 'trainingPlans',
  exercise: 'exercises',
  plan_exercise: 'planExercises',
  workout: 'workouts',
  exercise_set: 'exerciseSets',
};

const rowKey = (entity, row) => entity.match.map((col) => row[col]).join(':');

// ---------------------------------------------------------------------------
// Status for the UI

let status = { running: false, lastSyncedAt: null, lastError: null, offline: false, pendingCount: 0 };
const statusListeners = new Set();
const setStatus = (next) => {
  status = { ...status, ...next };
  statusListeners.forEach((fn) => fn(status));
};
export const getSyncStatus = () => status;
export const subscribeSyncStatus = (fn) => {
  statusListeners.add(fn);
  return () => statusListeners.delete(fn);
};

export const countPendingChanges = async () => {
  const db = await getDb();
  let total = 0;
  for (const entity of ENTITIES) {
    const row = await db.getFirstAsync(`SELECT COUNT(*) AS n FROM ${entity.table} WHERE syncStatus != 'synced'`);
    total += Number(row?.n) || 0;
  }
  return total;
};

// ---------------------------------------------------------------------------
// Push

const pushChanges = async (db, token) => {
  await Promise.all(
    ENTITIES.map((entity) => db.runAsync(`UPDATE ${entity.table} SET syncStatus = 'pending' WHERE syncStatus = 'error'`)),
  );

  for (let round = 0; round < MAX_PUSH_ROUNDS; round += 1) {
    const payload = {};
    let total = 0;
    let more = false;
    for (const entity of ENTITIES) {
      const rows = await db.getAllAsync(
        `SELECT ${entity.select} FROM ${entity.table} WHERE ${DIRTY} ORDER BY updatedAt LIMIT ${BATCH}`,
      );
      payload[entity.key] = rows;
      total += rows.length;
      if (rows.length === BATCH) more = true;
    }
    if (total === 0) return;

    const result = await apiRequest('POST', '/api/sync/push', { body: payload, token });
    const rejected = new Set(
      (result?.rejected || []).map((r) => `${REJECT_TYPES[r.type] || r.type}|${r.id}`),
    );
    const syncedAt = nowIsoString();

    for (const entity of ENTITIES) {
      const where = entity.match.map((col) => `${col} = ?`).join(' AND ');
      for (const row of payload[entity.key]) {
        const params = entity.match.map((col) => row[col]);
        if (rejected.has(`${entity.key}|${rowKey(entity, row)}`)) {
          await db.runAsync(`UPDATE ${entity.table} SET syncStatus = 'error' WHERE ${where} AND updatedAt = ?`, [
            ...params,
            row.updatedAt,
          ]);
        } else {
          // Only if nobody edited the row while the request was in flight.
          const extra = entity.noLastSynced ? '' : ', lastSyncedAt = ?';
          await db.runAsync(
            `UPDATE ${entity.table} SET syncStatus = 'synced'${extra} WHERE ${where} AND updatedAt = ?`,
            entity.noLastSynced ? [...params, row.updatedAt] : [syncedAt, ...params, row.updatedAt],
          );
        }
      }
    }
    if (!more) return;
  }
};

// ---------------------------------------------------------------------------
// Pull
//
// Each upsert only overwrites a local row that has no unsent changes, or whose
// changes are older than the server's (last write wins, same rule as the server).

const KEEP_NEWER_LOCAL = (table) => `WHERE ${table}.syncStatus = 'synced' OR ${table}.updatedAt <= excluded.updatedAt`;

const applyRemote = {
  trainingPlans: (db, r, userId, now) =>
    db.runAsync(
      `INSERT INTO training_plans (id, remoteId, userId, name, createdAt, updatedAt, deletedAt, lastSyncedAt, syncStatus)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'synced')
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, updatedAt = excluded.updatedAt,
         deletedAt = excluded.deletedAt, lastSyncedAt = excluded.lastSyncedAt, syncStatus = 'synced'
       ${KEEP_NEWER_LOCAL('training_plans')}`,
      [r.id, r.id, userId, r.name, r.createdAt, r.updatedAt, r.deletedAt || null, now],
    ),
  exercises: (db, r, userId, now) =>
    db.runAsync(
      `INSERT INTO exercises (id, remoteId, trainingPlanId, userId, name, sets, createdAt, updatedAt, deletedAt, lastSyncedAt, syncStatus)
       VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, 'synced')
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, sets = excluded.sets, updatedAt = excluded.updatedAt,
         deletedAt = excluded.deletedAt, lastSyncedAt = excluded.lastSyncedAt, syncStatus = 'synced'
       ${KEEP_NEWER_LOCAL('exercises')}`,
      [r.id, r.id, userId, r.name, Number(r.sets) || 0, r.createdAt, r.updatedAt, r.deletedAt || null, now],
    ),
  planExercises: (db, r, userId, now, newId) =>
    db.runAsync(
      `INSERT INTO training_plan_exercises (id, trainingPlanId, exerciseId, createdAt, updatedAt, deletedAt, syncStatus)
       VALUES (?, ?, ?, ?, ?, ?, 'synced')
       ON CONFLICT(trainingPlanId, exerciseId) DO UPDATE SET updatedAt = excluded.updatedAt,
         deletedAt = excluded.deletedAt, syncStatus = 'synced'
       ${KEEP_NEWER_LOCAL('training_plan_exercises')}`,
      [newId(), r.trainingPlanId, r.exerciseId, r.createdAt, r.updatedAt, r.deletedAt || null],
    ),
  workouts: (db, r, userId, now) =>
    db.runAsync(
      `INSERT INTO workouts (id, remoteId, trainingPlanId, userId, startedAt, completedAt, createdAt, updatedAt, deletedAt, lastSyncedAt, syncStatus)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced')
       ON CONFLICT(id) DO UPDATE SET startedAt = excluded.startedAt, completedAt = excluded.completedAt,
         updatedAt = excluded.updatedAt, deletedAt = excluded.deletedAt, lastSyncedAt = excluded.lastSyncedAt,
         syncStatus = 'synced'
       ${KEEP_NEWER_LOCAL('workouts')}`,
      [r.id, r.id, r.trainingPlanId, userId, r.startedAt, r.completedAt || null, r.createdAt, r.updatedAt, r.deletedAt || null, now],
    ),
  exerciseSets: (db, r, userId, now) =>
    db.runAsync(
      `INSERT INTO exercise_sets (id, remoteId, workoutId, exerciseId, setNumber, reps, weight, createdAt, updatedAt, deletedAt, lastSyncedAt, syncStatus)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced')
       ON CONFLICT(id) DO UPDATE SET setNumber = excluded.setNumber, reps = excluded.reps, weight = excluded.weight,
         updatedAt = excluded.updatedAt, deletedAt = excluded.deletedAt, lastSyncedAt = excluded.lastSyncedAt,
         syncStatus = 'synced'
       ${KEEP_NEWER_LOCAL('exercise_sets')}`,
      [r.id, r.id, r.workoutId, r.exerciseId, r.setNumber, r.reps, r.weight, r.createdAt, r.updatedAt, r.deletedAt || null, now],
    ),
};

const pullChanges = async (db, token, userId, newId) => {
  const since = (await getSyncValue(CURSOR_KEY, db)) || '0';
  const data = await apiRequest('GET', `/api/sync/pull?since=${encodeURIComponent(since)}`, { token });
  const now = nowIsoString();
  let applied = 0;
  let failed = 0;
  for (const entity of ENTITIES) {
    for (const row of data?.[entity.key] || []) {
      try {
        await applyRemote[entity.key](db, row, userId, now, newId);
        applied += 1;
      } catch (error) {
        failed += 1;
        console.warn(`[sync] ${entity.key} ${rowKey(entity, row)} konnte nicht übernommen werden`, error);
      }
    }
  }
  // Keep the old cursor if something failed, so the next run tries again.
  if (!failed && data?.cursor) await setSyncValue(CURSOR_KEY, String(data.cursor), db);
  if (applied > 0) notifyRemoteChange();
  if (failed) throw new Error(`${failed} Einträge vom Server konnten nicht übernommen werden.`);
};

// ---------------------------------------------------------------------------
// Runner

let currentRun = null;
let runAgain = false;
let newIdFactory = null;

export const configureSync = ({ newId }) => {
  newIdFactory = newId;
};

const runOnce = async () => {
  const session = getSession();
  const userId = getCurrentUserId();
  if (session.status !== 'signedIn' || !userId) return;

  if (!(await isOnline())) {
    setStatus({ offline: true, pendingCount: await countPendingChanges() });
    return;
  }

  setStatus({ running: true });
  const db = await getDb();
  try {
    await refreshTokenIfNeeded().catch((error) => {
      if (error instanceof ApiError && error.status === 401) throw error;
    });
    const token = getToken();
    await pushChanges(db, token);
    await pullChanges(db, token, userId, newIdFactory);
    const syncedAt = nowIsoString();
    await setSyncValue('lastSyncedAt', syncedAt, db);
    setStatus({ lastSyncedAt: syncedAt, lastError: null, offline: false });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      await handleUnauthorized();
    } else if (isNetworkError(error)) {
      setStatus({ offline: true });
    } else {
      setStatus({ lastError: error.message || 'Synchronisierung fehlgeschlagen.' });
    }
  } finally {
    setStatus({ running: false, pendingCount: await countPendingChanges().catch(() => status.pendingCount) });
  }
};

// Runs a sync now; calls during a run are folded into one follow-up run.
export const syncNow = async () => {
  if (currentRun) {
    runAgain = true;
    return currentRun;
  }
  currentRun = (async () => {
    try {
      do {
        runAgain = false;
        await runOnce();
      } while (runAgain);
    } finally {
      currentRun = null;
    }
  })();
  return currentRun;
};

export const loadSyncStatus = async () => {
  const lastSyncedAt = await getSyncValue('lastSyncedAt');
  setStatus({ lastSyncedAt, pendingCount: await countPendingChanges() });
};
