import api from './apiClient';

export const orgApi = {
  list: () => api.get('/organizations').then((r) => r.data.data || []),
  create: (payload) => api.post('/organizations', payload).then((r) => r.data.data),
  show: (id) => api.get(`/organizations/${id}`).then((r) => r.data.data),
  update: (id, payload) => api.patch(`/organizations/${id}`, payload).then((r) => r.data.data),
  remove: (id) => api.delete(`/organizations/${id}`).then((r) => r.data),
};

export const membershipApi = {
  list: (params) => api.get('/memberships', { params }).then((r) => r.data),
  create: (payload) => api.post('/memberships', payload).then((r) => r.data.data),
  update: (id, payload) => api.patch(`/memberships/${id}`, payload).then((r) => r.data.data),
  remove: (id) => api.delete(`/memberships/${id}`).then((r) => r.data),
};

export const eventApi = {
  list: (params) => api.get('/events', { params }).then((r) => r.data),
  show: (id) => api.get(`/events/${id}`).then((r) => r.data.data),
  create: (payload) => api.post('/events', payload).then((r) => r.data.data),
  update: (id, payload) => {
    if (typeof FormData !== 'undefined' && payload instanceof FormData) {
      payload.append('_method', 'PATCH');
      return api.post(`/events/${id}`, payload).then((r) => r.data.data);
    }
    return api.patch(`/events/${id}`, payload).then((r) => r.data.data);
  },
  remove: (id) => api.delete(`/events/${id}`).then((r) => r.data),
  stats: (id) => api.get(`/events/${id}/stats`).then((r) => r.data.data),
  aiInsights: (id) => api.post(`/events/${id}/ai-insights`).then((r) => r.data.data),
};

export const formApi = {
  getPublic: (eventId) => api.get(`/events/${eventId}/form`).then((r) => r.data),
  getManage: (eventId) => api.get(`/events/${eventId}/form/manage`).then((r) => r.data.data),
  save: (eventId, schema_json) => api.post(`/events/${eventId}/form`, { schema_json }).then((r) => r.data),
};

export const publicEventApi = {
  list: (params) => api.get('/public/events', { params }).then((r) => r.data),
  show: (id) => api.get(`/public/events/${id}`).then((r) => r.data.data),
  askAssistant: (eventId, question) => api.post(`/public/events/${eventId}/assistant`, { question }).then((r) => r.data.data),
  askCatalogAssistant: (question, history = []) => api.post('/public/assistant', { question, history }).then((r) => r.data.data),
  register: (eventId, payload) => api.post(`/events/${eventId}/register`, payload).then((r) => r.data.data),
};

export const registrationApi = {
  list: (eventId, params) => api.get(`/events/${eventId}/registrations`, { params }).then((r) => r.data),
  cancel: (id) => api.post(`/registrations/${id}/cancel`).then((r) => r.data.data),
};

export const participantApi = {
  list: (params) => api.get('/participants', { params }).then((r) => r.data),
  show: (id) => api.get(`/participants/${id}`).then((r) => r.data.data),
};

export const ticketApi = {
  verifyPublic: (token) => api.get(`/tickets/${encodeURIComponent(token)}`).then((r) => r.data.data),
  listByEvent: (eventId, params) => api.get(`/events/${eventId}/tickets`, { params }).then((r) => r.data),
  revoke: (ticketId) => api.post(`/tickets/${ticketId}/revoke`).then((r) => r.data.data),
};

export const gateApi = {
  list: (params) => api.get('/gates', { params }).then((r) => r.data),
  show: (id) => api.get(`/gates/${id}`).then((r) => r.data.data),
  create: (payload) => api.post('/gates', payload).then((r) => r.data.data),
  update: (id, payload) => api.patch(`/gates/${id}`, payload).then((r) => r.data.data),
  remove: (id) => api.delete(`/gates/${id}`).then((r) => r.data),
};

export const deviceApi = {
  list: (params) => api.get('/devices', { params }).then((r) => r.data),
  show: (id) => api.get(`/devices/${id}`).then((r) => r.data.data),
  create: (payload) => api.post('/devices', payload).then((r) => r.data.data),
  update: (id, payload) => api.patch(`/devices/${id}`, payload).then((r) => r.data.data),
  remove: (id) => api.delete(`/devices/${id}`).then((r) => r.data),
};

export const checkinApi = {
  history: (eventId, params) => api.get(`/events/${eventId}/check-ins`, { params }).then((r) => r.data),
  scan: (eventId, payload) => api.post(`/events/${eventId}/check-in`, payload).then((r) => r.data),
};

export const scannerAccessApi = {
  show: (eventId) => api.get(`/events/${eventId}/scanner-access`).then((r) => r.data.data),
  create: (eventId, payload = {}) => api.post(`/events/${eventId}/scanner-access`, payload).then((r) => r.data.data),
  revoke: (eventId) => api.delete(`/events/${eventId}/scanner-access`).then((r) => r.data),
};

export const publicScannerApi = {
  activate: (code) => api.post('/scanner/activate', { code }).then((r) => r.data.data),
  session: (token) => api.get('/scanner/session', { scannerToken: token }).then((r) => r.data.data),
  revokeSession: (token) => api.delete('/scanner/session', { scannerToken: token }).then((r) => r.data),
  scan: (token, eventId, payload) => api.post(`/scanner/events/${eventId}/check-in`, payload, { scannerToken: token }).then((r) => r.data),
};

export const auditApi = {
  list: (params) => api.get('/audit-logs', { params }).then((r) => r.data),
};

export const checkerAssignmentApi = {
  list: (eventId) => api.get(`/events/${eventId}/checkers`).then((r) => r.data),
  assign: (eventId, userId) => api.post(`/events/${eventId}/checkers`, { user_id: Number(userId) }).then((r) => r.data),
  remove: (eventId, userId) => api.delete(`/events/${eventId}/checkers/${userId}`).then((r) => r.data),
};

export const meApi = {
  registrations: (params) => api.get('/me/registrations', { params }).then((r) => r.data),
  tickets: (params) => api.get('/me/tickets', { params }).then((r) => r.data),
};
