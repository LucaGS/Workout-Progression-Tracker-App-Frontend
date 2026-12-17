// Minimal stand-in for the expo-sqlite async API on top of Node's built-in SQLite,
// so migrations and sync can be tested against a real database.
const { DatabaseSync } = require('node:sqlite');

const normalize = (params) => (params || []).map((v) => (v === undefined ? null : v));

const openTestDb = () => {
  const raw = new DatabaseSync(':memory:');
  return {
    raw,
    execAsync: async (sql) => raw.exec(sql),
    runAsync: async (sql, params) => {
      const r = raw.prepare(sql).run(...normalize(params));
      return { changes: Number(r.changes), lastInsertRowId: Number(r.lastInsertRowid) };
    },
    getAllAsync: async (sql, params) => raw.prepare(sql).all(...normalize(params)).map((row) => ({ ...row })),
    getFirstAsync: async (sql, params) => {
      const row = raw.prepare(sql).get(...normalize(params));
      return row ? { ...row } : null;
    },
  };
};

module.exports = { openTestDb };
