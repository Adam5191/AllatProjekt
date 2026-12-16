const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
const AUTH_STORAGE_KEY = 'allatborze-auth';

export function getAuth() {
  try {
    return JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) || 'null');
  } catch {
    return null;
  }
}

export function saveAuth(auth) {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth));
  window.dispatchEvent(new Event('allatborze-auth-change'));
}

export function clearAuth() {
  localStorage.removeItem(AUTH_STORAGE_KEY);
  localStorage.removeItem('allatborze-favorites');
  window.dispatchEvent(new Event('allatborze-auth-change'));
}

export async function apiFetch(endpoint, options = {}) {
  const headers = new Headers(options.headers || {});
  let body = options.body;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  if (options.auth) {
    const auth = getAuth();
    if (auth?.token) headers.set('Authorization', `Bearer ${auth.token}`);
  }
  if (body && typeof body !== 'string' && !isFormData) {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(body);
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
    body,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(result.message || 'Nem sikerült kapcsolódni a szerverhez.');
  }
  return result;
}

// Resolves paths served from the backend when VITE_API_URL points to another host.
export function mediaUrl(filePath) {
  if (!filePath || /^https?:\/\//i.test(filePath)) return filePath;
  if (/^https?:\/\//i.test(API_BASE)) return new URL(filePath, `${API_BASE}/`).toString();
  return filePath;
}