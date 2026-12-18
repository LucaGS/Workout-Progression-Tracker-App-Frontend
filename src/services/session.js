import { apiRequest } from './api';
import { readSecret, writeSecret, deleteSecret } from './tokenStorage';
import { attachAccount, clearLocalData } from '../data/repositories/accountRepository';

const TOKEN_KEY = 'auth.token';
const USER_KEY = 'auth.user';
const TOKEN_ISSUED_KEY = 'auth.issuedAt';
const REFRESH_AFTER_MS = 3 * 24 * 60 * 60 * 1000; // server tokens live 30 days

// status: 'loading' | 'signedOut' | 'signedIn'
let state = { status: 'loading', user: null, token: null, expired: false };
const listeners = new Set();

const setState = (next) => {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener(state));
};

export const getSession = () => state;
export const getCurrentUserId = () => state.user?.id || null;
export const getToken = () => state.token;

export const subscribeSession = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const persist = async (token, user) => {
  await writeSecret(TOKEN_KEY, token);
  await writeSecret(USER_KEY, JSON.stringify(user));
  await writeSecret(TOKEN_ISSUED_KEY, String(Date.now()));
};

// Restores a stored login. Works offline: the user keeps working on the local cache.
export const restoreSession = async () => {
  try {
    const [token, rawUser] = await Promise.all([readSecret(TOKEN_KEY), readSecret(USER_KEY)]);
    const user = rawUser ? JSON.parse(rawUser) : null;
    if (token && user?.id) {
      setState({ status: 'signedIn', token, user, expired: false });
      return;
    }
  } catch {
    // fall through to signed out
  }
  setState({ status: 'signedOut', token: null, user: null });
};

const completeAuth = async ({ token, user }) => {
  await attachAccount(user);
  await persist(token, user);
  setState({ status: 'signedIn', token, user, expired: false });
  return user;
};

export const login = async ({ mail, password }) =>
  completeAuth(await apiRequest('POST', '/api/auth/login', { body: { mail: mail.trim(), password } }));

export const signup = async ({ name, mail, password }) =>
  completeAuth(
    await apiRequest('POST', '/api/auth/signup', { body: { name: name.trim(), mail: mail.trim(), password } }),
  );

const dropCredentials = async () => {
  await Promise.all([deleteSecret(TOKEN_KEY), deleteSecret(USER_KEY), deleteSecret(TOKEN_ISSUED_KEY)]);
};

// Explicit logout clears the device. Unsynced changes are the caller's concern (see SettingsScreen).
export const logout = async () => {
  await clearLocalData();
  await dropCredentials();
  setState({ status: 'signedOut', token: null, user: null, expired: false });
};

// Token rejected by the server: ask for login again, but keep the local cache so
// unsynced changes are uploaded after the next login with the same account.
export const handleUnauthorized = async () => {
  if (state.status !== 'signedIn') return;
  await dropCredentials();
  setState({ status: 'signedOut', token: null, expired: true });
};

// Keeps the 30-day token fresh while the app is in use.
export const refreshTokenIfNeeded = async () => {
  if (state.status !== 'signedIn' || !state.token) return;
  const issuedAt = Number(await readSecret(TOKEN_ISSUED_KEY)) || 0;
  if (Date.now() - issuedAt < REFRESH_AFTER_MS) return;
  const result = await apiRequest('POST', '/api/auth/refresh', { token: state.token });
  await persist(result.token, result.user);
  setState({ token: result.token, user: result.user });
};
