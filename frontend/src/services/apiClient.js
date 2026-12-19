import axios from 'axios';

const TOKEN_KEY = 'eventpass.token';
const ORG_KEY = 'eventpass.orgId';
const MODE_KEY_PREFIX = 'eventpass.mode.';

const TENANT_ROUTE_PATTERNS = [
  { pattern: /^\/memberships(?:\/[^/]+)?$/ },
  { pattern: /^\/events$/ },
  { pattern: /^\/events\/[^/]+$/ },
  { pattern: /^\/events\/[^/]+\/form\/manage$/ },
  { pattern: /^\/events\/[^/]+\/form$/, methods: ['post'] },
  { pattern: /^\/events\/[^/]+\/(?:registrations|tickets|check-ins|check-in|stats|ai-insights)$/ },
  { pattern: /^\/events\/[^/]+\/scanner-access$/ },
  { pattern: /^\/events\/[^/]+\/checkers(?:\/[^/]+)?$/ },
  { pattern: /^\/registrations\/[^/]+\/cancel$/ },
  { pattern: /^\/participants(?:\/[^/]+)?$/ },
  { pattern: /^\/tickets\/[^/]+\/revoke$/ },
  { pattern: /^\/gates(?:\/[^/]+)?$/ },
  { pattern: /^\/devices(?:\/[^/]+)?$/ },
  { pattern: /^\/audit-logs$/ },
];

export function normalizeApiPath(url = '', baseURL = '/api/v1') {
  let path = String(url).split('?')[0].split('#')[0];
  path = path.replace(/^https?:\/\/[^/]+/i, '');
  const normalizedBase = String(baseURL || '').replace(/^https?:\/\/[^/]+/i, '').replace(/\/+$/, '');
  if (normalizedBase && path.startsWith(normalizedBase)) {
    path = path.slice(normalizedBase.length);
  }
  if (!path.startsWith('/')) path = `/${path}`;
  return path.length > 1 ? path.replace(/\/+$/, '') : path;
}

export function requiresOrganizationContext(config = {}) {
  const path = normalizeApiPath(config.url, config.baseURL || api.defaults.baseURL);
  const method = (config.method || 'get').toLowerCase();
  return TENANT_ROUTE_PATTERNS.some((rule) => (
    rule.pattern.test(path) && (!rule.methods || rule.methods.includes(method))
  ));
}

function setHeader(headers, key, value) {
  if (typeof headers?.set === 'function') {
    headers.set(key, value);
  } else if (headers) {
    headers[key] = value;
  }
}

function removeHeader(headers, key) {
  if (typeof headers?.delete === 'function') {
    headers.delete(key);
  } else if (headers) {
    delete headers[key];
  }
}

// Accès centralisé au stockage : seul endroit qui touche au jeton Sanctum et à l'organisation active.
export const session = {
  getToken: () => localStorage.getItem(TOKEN_KEY),
  setToken: (t) => localStorage.setItem(TOKEN_KEY, t),
  getOrgId: () => localStorage.getItem(ORG_KEY),
  setOrgId: (id) => {
    if (id === null || id === undefined || id === '') {
      localStorage.removeItem(ORG_KEY);
    } else {
      localStorage.setItem(ORG_KEY, String(id));
    }
  },
  clearOrgId: () => localStorage.removeItem(ORG_KEY),
  getMode: (userId) => (userId ? localStorage.getItem(`${MODE_KEY_PREFIX}${userId}`) : null),
  setMode: (userId, mode) => {
    if (!userId) return;
    if (!mode) localStorage.removeItem(`${MODE_KEY_PREFIX}${userId}`);
    else localStorage.setItem(`${MODE_KEY_PREFIX}${userId}`, mode);
  },
  clear: () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ORG_KEY);
  },
};

export const SESSION_EXPIRED_EVENT = 'eventpass:session-expired';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  config.headers = config.headers || {};
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    removeHeader(config.headers, 'Content-Type');
  }
  const token = config.scannerToken || session.getToken();
  if (token) setHeader(config.headers, 'Authorization', `Bearer ${token}`);

  const orgId = session.getOrgId();
  if (requiresOrganizationContext(config) && orgId) {
    setHeader(config.headers, 'X-Organization-Id', orgId);
  } else {
    removeHeader(config.headers, 'X-Organization-Id');
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (error) => {
    const isLogin = error.config?.url?.includes('/auth/login');
    if (error.response?.status === 401 && !isLogin && !error.config?.scannerToken && session.getToken()) {
      session.clear();
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    }
    return Promise.reject(error);
  },
);

export default api;
