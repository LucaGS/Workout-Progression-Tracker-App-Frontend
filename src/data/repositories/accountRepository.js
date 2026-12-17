import { getDb } from '../../infrastructure/db/connection';
import { runInTransaction } from '../../infrastructure/db/transactions';
import { nowIsoString } from '../../utils/dates';

const ACCOUNT_KEY = 'accountUserId';
export const CURSOR_KEY = 'pullCursor';

const DATA_TABLES = ['exercise_sets', 'training_plan_exercises', 'workouts', 'exercises', 'training_plans', 'outbox'];

export const getSyncValue = async (key, providedDb) => {
  const db = providedDb || (await getDb());
  const row = await db.getFirstAsync('SELECT value FROM sync_state WHERE key = ?', [key]);
  return row ? row.value : null;
};

export const setSyncValue = async (key, value, providedDb) => {
  const db = providedDb || (await getDb());
  await db.runAsync('INSERT OR REPLACE INTO sync_state (key, value) VALUES (?, ?)', [key, value]);
};

const upsertUser = async (db, user) => {
  const timestamp = nowIsoString();
  await db.runAsync(
    `
    INSERT INTO users (id, remoteId, name, mail, password, createdAt, updatedAt, deletedAt, lastSyncedAt, syncStatus)
    VALUES (?, ?, ?, ?, '', ?, ?, NULL, NULL, 'synced')
    ON CONFLICT(id) DO UPDATE SET name = excluded.name, mail = excluded.mail, updatedAt = excluded.updatedAt
  `,
    [user.id, user.id, user.name || '', user.mail || '', user.createdAt || timestamp, timestamp],
  );
};

const wipe = async (db) => {
  for (const table of DATA_TABLES) {
    await db.runAsync(`DELETE FROM ${table}`);
  }
  await db.runAsync('DELETE FROM users');
  await db.runAsync('DELETE FROM sync_state WHERE key IN (?, ?, ?)', [ACCOUNT_KEY, CURSOR_KEY, 'lastSyncedAt']);
};

// Binds the local cache to the signed-in account.
// - First login on this device: data from the old offline-only version is taken over
//   into the account and marked for upload.
// - Same account as before: nothing changes.
// - Different account: the cache of the previous account is cleared.
export const attachAccount = async (user) =>
  runInTransaction(async (db) => {
    const previous = await getSyncValue(ACCOUNT_KEY, db);
    if (previous && previous !== user.id) {
      await wipe(db);
    }
    await upsertUser(db, user);

    if (!previous) {
      const others = await db.getAllAsync('SELECT id FROM users WHERE id != ?', [user.id]);
      if (others.length > 0) {
        await db.runAsync("UPDATE training_plans SET userId = ?, syncStatus = 'pending'", [user.id]);
        await db.runAsync("UPDATE exercises SET userId = ?, syncStatus = 'pending'", [user.id]);
        await db.runAsync("UPDATE workouts SET userId = ?, syncStatus = 'pending'", [user.id]);
        await db.runAsync("UPDATE exercise_sets SET syncStatus = 'pending'");
        await db.runAsync("UPDATE training_plan_exercises SET syncStatus = 'pending'");
        await db.runAsync('DELETE FROM outbox');
        await db.runAsync('DELETE FROM users WHERE id != ?', [user.id]);
      }
      await setSyncValue(CURSOR_KEY, '0', db);
    }
    await setSyncValue(ACCOUNT_KEY, user.id, db);
  });

// Explicit logout: nothing of this account stays on the device.
export const clearLocalData = async () => runInTransaction(async (db) => wipe(db));
