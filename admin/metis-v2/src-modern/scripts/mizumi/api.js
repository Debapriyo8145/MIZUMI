const TOKEN_KEY = 'mizumiAdminToken';
const EMAIL_KEY = 'mizumiAdminEmail';

function resolveApiBase() {
  const configured = document.querySelector('meta[name="mizumi-api-base"]')?.content?.trim();
  if (configured) return configured.replace(/\/$/, '');
  return `${window.location.protocol}//${window.location.hostname}:5000/api/v1`;
}

export const API_BASE_URL = resolveApiBase();

export function getAdminToken() {
  return sessionStorage.getItem(TOKEN_KEY) || '';
}

export function getAdminEmail() {
  return sessionStorage.getItem(EMAIL_KEY) || '';
}

export function clearAdminSession() {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(EMAIL_KEY);
}

export async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers || {});
  headers.set('Accept', 'application/json');
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const token = getAdminToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`, {
      ...options,
      headers
    });
  } catch {
    throw new Error('Unable to connect to the MIZUMI backend. Check the API server and CORS configuration.');
  }

  const data = await response.json().catch(() => ({}));
  if (response.status === 401 || response.status === 403) {
    clearAdminSession();
    if (document.body?.dataset.page !== 'login') window.location.replace('./login.html');
    throw new Error(data.message || 'Your admin session has expired. Please sign in again.');
  }
  if (!response.ok || data.success === false) {
    throw new Error(data.message || `Request failed (${response.status}).`);
  }
  return data;
}

export async function adminLogin(email, password) {
  const data = await apiRequest('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim(), password })
  });
  if (!data.success || !data.token || !data.admin?.email) {
    throw new Error(data.message || 'The backend returned an incomplete login response.');
  }
  sessionStorage.setItem(TOKEN_KEY, data.token);
  sessionStorage.setItem(EMAIL_KEY, data.admin.email);
  return data;
}

export function adminLogout() {
  clearAdminSession();
  window.location.replace('./login.html');
}

export function requireAdminSession() {
  const isLoginPage = document.body?.dataset.page === 'login';
  if (!isLoginPage && !getAdminToken()) {
    window.location.replace('./login.html');
    return false;
  }
  return true;
}
