import { describe, expect, it, vi } from 'vitest';
import api, {
  normalizeApiPath,
  requiresOrganizationContext,
  session,
  SESSION_EXPIRED_EVENT,
} from '../services/apiClient';

describe('normalizeApiPath & requiresOrganizationContext', () => {
  it('normalizes relative, prefixed, absolute and query URLs', () => {
    expect(normalizeApiPath('/events?page=2')).toBe('/events');
    expect(normalizeApiPath('events/12/stats')).toBe('/events/12/stats');
    expect(normalizeApiPath('/api/v1/organizations/3')).toBe('/organizations/3');
    expect(normalizeApiPath('http://127.0.0.1:8000/api/v1/public/events/5?foo=bar')).toBe('/public/events/5');
  });

  it('does NOT send X-Organization-Id to auth, organization, or public endpoints', () => {
    const nonTenantEndpoints = [
      ['post', '/auth/register'],
      ['post', '/auth/login'],
      ['post', '/auth/logout'],
      ['get', '/user'],
      ['get', '/organizations'],
      ['post', '/organizations'],
      ['get', '/organizations/1'],
      ['patch', '/organizations/1'],
      ['delete', '/organizations/1'],
      ['get', '/public/events'],
      ['get', '/public/events/10'],
      ['get', '/events/10/form'],
      ['post', '/events/10/register'],
      ['get', '/tickets/raw-token-abc'],
      ['get', '/me/registrations'],
      ['get', '/me/tickets'],
    ];

    nonTenantEndpoints.forEach(([method, url]) => {
      expect(requiresOrganizationContext({ method, url }), `${method.toUpperCase()} ${url}`).toBe(false);
    });
  });

  it('DOES send X-Organization-Id to all tenant-scoped endpoints', () => {
    const tenantEndpoints = [
      ['get', '/memberships'],
      ['post', '/memberships'],
      ['patch', '/memberships/4'],
      ['delete', '/memberships/4'],
      ['get', '/events'],
      ['post', '/events'],
      ['get', '/events/9'],
      ['patch', '/events/9'],
      ['delete', '/events/9'],
      ['get', '/events/9/form/manage'],
      ['post', '/events/9/form'],
      ['get', '/events/9/registrations'],
      ['post', '/registrations/12/cancel'],
      ['get', '/participants'],
      ['get', '/participants/5'],
      ['get', '/events/9/tickets'],
      ['post', '/tickets/7/revoke'],
      ['get', '/events/9/check-ins'],
      ['post', '/events/9/check-in'],
      ['get', '/events/9/checkers'],
      ['post', '/events/9/checkers'],
      ['delete', '/events/9/checkers/4'],
      ['get', '/gates'],
      ['post', '/gates'],
      ['patch', '/gates/2'],
      ['delete', '/gates/2'],
      ['get', '/devices'],
      ['post', '/devices'],
      ['patch', '/devices/3'],
      ['delete', '/devices/3'],
      ['get', '/events/9/stats'],
      ['get', '/audit-logs'],
    ];

    tenantEndpoints.forEach(([method, url]) => {
      expect(requiresOrganizationContext({ method, url }), `${method.toUpperCase()} ${url}`).toBe(true);
    });
  });

  it('request interceptor attaches X-Organization-Id only when required and removes stale header otherwise', async () => {
    session.setToken('test-token');
    session.setOrgId(7);

    const requestHandler = api.interceptors.request.handlers[0].fulfilled;

    const orgsConfig = requestHandler({
      method: 'get',
      url: '/organizations',
      headers: { 'X-Organization-Id': '999' },
    });
    expect(orgsConfig.headers.Authorization).toBe('Bearer test-token');
    expect(orgsConfig.headers['X-Organization-Id']).toBeUndefined();

    const publicFormConfig = requestHandler({
      method: 'get',
      url: '/events/5/form',
      headers: {},
    });
    expect(publicFormConfig.headers['X-Organization-Id']).toBeUndefined();

    const saveFormConfig = requestHandler({
      method: 'post',
      url: '/events/5/form',
      headers: {},
    });
    expect(saveFormConfig.headers['X-Organization-Id']).toBe('7');

    const eventsConfig = requestHandler({
      method: 'get',
      url: '/events',
      headers: {},
    });
    expect(eventsConfig.headers['X-Organization-Id']).toBe('7');
  });

  it('401 response interceptor clears session and dispatches expired event except on /auth/login', async () => {
    const errorHandler = api.interceptors.response.handlers[0].rejected;
    const listener = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, listener);

    session.setToken('tok-1');
    session.setOrgId(3);

    await expect(
      errorHandler({ config: { url: '/auth/login' }, response: { status: 401 } }),
    ).rejects.toBeDefined();
    expect(session.getToken()).toBe('tok-1');
    expect(listener).not.toHaveBeenCalled();

    await expect(
      errorHandler({ config: { url: '/events' }, response: { status: 401 } }),
    ).rejects.toBeDefined();
    expect(session.getToken()).toBeNull();
    expect(session.getOrgId()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);

    window.removeEventListener(SESSION_EXPIRED_EVENT, listener);
  });
});
