import { Pool, QueryResultRow } from 'pg';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL ist nicht gesetzt');
}

export const pool = new Pool({
  connectionString,
  ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : false,
});

export const query = <T extends QueryResultRow = any>(text: string, params?: unknown[]) =>
  pool.query<T>(text, params);

export const migrate = async (): Promise<void> => {
  await query(`
    CREATE EXTENSION IF NOT EXISTS pgcrypto;

    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name TEXT NOT NULL,
      mail TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS training_plans (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      deleted_at TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS idx_training_plans_user ON training_plans(user_id);

    CREATE TABLE IF NOT EXISTS exercises (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      sets INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      deleted_at TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS idx_exercises_user ON exercises(user_id);

    CREATE TABLE IF NOT EXISTS training_plan_exercises (
      training_plan_id UUID NOT NULL REFERENCES training_plans(id) ON DELETE CASCADE,
      exercise_id UUID NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (training_plan_id, exercise_id)
    );

    CREATE TABLE IF NOT EXISTS workouts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      training_plan_id UUID NOT NULL REFERENCES training_plans(id) ON DELETE CASCADE,
      started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      completed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      deleted_at TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS idx_workouts_user_plan ON workouts(user_id, training_plan_id);

    CREATE TABLE IF NOT EXISTS exercise_sets (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      workout_id UUID NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
      exercise_id UUID NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
      set_number INTEGER NOT NULL,
      reps INTEGER NOT NULL DEFAULT 0,
      weight REAL NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      deleted_at TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS idx_sets_workout ON exercise_sets(workout_id);
    CREATE INDEX IF NOT EXISTS idx_sets_exercise ON exercise_sets(exercise_id);
  `);
  await migrateSync();
};

const SYNC_TABLES = ['training_plans', 'exercises', 'training_plan_exercises', 'workouts', 'exercise_sets'];

// Sync support: every row gets a monotonically increasing revision number,
// bumped by a trigger on each insert/update. Clients pull "everything with
// rev > my cursor", so the cursor never depends on device clocks.
const migrateSync = async (): Promise<void> => {
  await query(`
    CREATE SEQUENCE IF NOT EXISTS sync_rev_seq;

    CREATE OR REPLACE FUNCTION bump_sync_rev() RETURNS trigger AS $$
    BEGIN
      NEW.rev := nextval('sync_rev_seq');
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    -- Plan membership becomes soft-deletable so removals can be synced.
    ALTER TABLE training_plan_exercises ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
    ALTER TABLE training_plan_exercises ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
  `);
  for (const table of SYNC_TABLES) {
    await query(`
      ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS rev BIGINT;
      UPDATE ${table} SET rev = nextval('sync_rev_seq') WHERE rev IS NULL;
      ALTER TABLE ${table} ALTER COLUMN rev SET NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_${table}_rev ON ${table}(rev);
      DROP TRIGGER IF EXISTS trg_${table}_rev ON ${table};
      CREATE TRIGGER trg_${table}_rev BEFORE INSERT OR UPDATE ON ${table}
        FOR EACH ROW EXECUTE FUNCTION bump_sync_rev();
    `);
  }
};

