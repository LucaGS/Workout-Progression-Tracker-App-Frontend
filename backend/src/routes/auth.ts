import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../db';
import { signToken, requireAuth } from '../auth';
import { wrap, badRequest, HttpError } from '../util';

const router = Router();

const USER_COLS = 'id, name, mail, created_at AS "createdAt"';

router.post('/signup', wrap(async (req, res) => {
  const { name, mail, password } = req.body || {};
  if (!name || !mail || !password) throw badRequest('name, mail und password sind erforderlich');
  if (String(password).length < 6) throw badRequest('Passwort muss mindestens 6 Zeichen haben');
  const hash = await bcrypt.hash(String(password), 10);
  try {
    const { rows } = await query(
      `INSERT INTO users (name, mail, password_hash) VALUES ($1, lower($2), $3) RETURNING ${USER_COLS}`,
      [String(name).trim(), String(mail).trim(), hash],
    );
    res.status(201).json({ token: signToken(rows[0]), user: rows[0] });
  } catch (err) {
    if ((err as { code?: string }).code === '23505') throw new HttpError(409, 'E-Mail ist bereits registriert');
    throw err;
  }
}));

router.post('/login', wrap(async (req, res) => {
  const { mail, password } = req.body || {};
  if (!mail || !password) throw badRequest('mail und password sind erforderlich');
  const { rows } = await query(
    `SELECT ${USER_COLS}, password_hash FROM users WHERE mail = lower($1)`,
    [String(mail).trim()],
  );
  const user = rows[0];
  if (!user || !(await bcrypt.compare(String(password), user.password_hash))) {
    throw new HttpError(401, 'E-Mail oder Passwort falsch');
  }
  delete user.password_hash;
  res.json({ token: signToken(user), user });
}));

router.get('/me', requireAuth, wrap(async (req, res) => {
  const { rows } = await query(`SELECT ${USER_COLS} FROM users WHERE id = $1`, [req.userId]);
  if (!rows[0]) throw new HttpError(404, 'User nicht gefunden');
  res.json(rows[0]);
}));

// Issues a fresh token for a still-valid one, so the app stays signed in while it is used.
router.post('/refresh', requireAuth, wrap(async (req, res) => {
  const { rows } = await query(`SELECT ${USER_COLS} FROM users WHERE id = $1`, [req.userId]);
  if (!rows[0]) throw new HttpError(401, 'User nicht gefunden');
  res.json({ token: signToken(rows[0]), user: rows[0] });
}));

export default router;
