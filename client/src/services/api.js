/**
 * Centralized API client for IncubAI REST endpoints.
 * Automatically attaches CSRF header `X-Requested-With: incubai` on state-changing calls
 * and sends httpOnly session cookies via `credentials: 'include'`.
 */

let onUnauthorizedHandler = null;
let onNetworkStatusHandler = null;

export function registerApiHandlers({ onUnauthorized, onNetworkStatus }) {
  onUnauthorizedHandler = onUnauthorized || null;
  onNetworkStatusHandler = onNetworkStatus || null;
}

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export async function apiRequest(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const headers = { ...(options.headers || {}) };

  if (method !== 'GET' && method !== 'HEAD') {
    headers['X-Requested-With'] = 'incubai';
  }

  let body = options.body;
  if (body !== undefined && body !== null && typeof body === 'object' && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(path, {
      method,
      headers,
      body,
      credentials: 'include',
    });
    if (onNetworkStatusHandler) onNetworkStatusHandler(false);
  } catch (err) {
    if (onNetworkStatusHandler) onNetworkStatusHandler(true);
    throw new ApiError(0, 'NETWORK_ERROR', 'Unable to reach IncubAI server.');
  }

  if (res.status === 401 && onUnauthorizedHandler && !path.startsWith('/api/auth/login')) {
    onUnauthorizedHandler();
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('text/csv')) {
    const text = await res.text();
    if (!res.ok) throw new ApiError(res.status, 'EXPORT_ERROR', 'Failed to export CSV');
    return text;
  }

  const data = contentType.includes('application/json') ? await res.json() : null;
  if (!res.ok) {
    const code = data?.error?.code || (res.status === 429 ? 'RATE_LIMITED' : 'API_ERROR');
    const msg =
      res.status === 429
        ? 'Rate limit reached. Please wait a moment and try again.'
        : data?.error?.message ||
          (res.status >= 500
            ? `Backend API unavailable (${res.status}). Ensure the server is running.`
            : `Request failed (${res.status})`);
    throw new ApiError(res.status, code, msg);
  }

  return data;
}

export const api = {
  get: (path) => apiRequest(path, { method: 'GET' }),
  post: (path, body) => apiRequest(path, { method: 'POST', body }),
  put: (path, body) => apiRequest(path, { method: 'PUT', body }),
  patch: (path, body) => apiRequest(path, { method: 'PATCH', body }),
  del: (path, body) => apiRequest(path, { method: 'DELETE', body }),
};
