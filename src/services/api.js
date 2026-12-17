import { backendUrl } from '../../constants';

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

// status 0 = no connection / timeout
export const isNetworkError = (error) => error instanceof ApiError && error.status === 0;

const REQUEST_TIMEOUT_MS = 20000;

export const apiRequest = async (method, path, { body, token } = {}) => {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS) : null;
  let response;
  try {
    response = await fetch(`${backendUrl}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller?.signal,
    });
  } catch (error) {
    throw new ApiError('Keine Verbindung zum Server. Prüfe deine Internetverbindung.', 0);
  } finally {
    if (timer) clearTimeout(timer);
  }

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!response.ok) {
    const message = (data && data.error) || `Serverfehler (${response.status})`;
    throw new ApiError(message, response.status);
  }
  return data;
};
