import { describe, expect, it } from 'vitest';
import { parseApiError } from '../utils/errors';
import { can, translateRole } from '../utils/permissions';
import { formatDate, formatDateTime, formatNumber } from '../utils/format';

describe('parseApiError', () => {
  it('handles network and timeout errors with no response', () => {
    expect(parseApiError({})).toEqual({
      message: 'Impossible de joindre le serveur. Vérifiez votre connexion.',
      fieldErrors: {},
      status: 0,
    });

    expect(parseApiError({ code: 'ECONNABORTED' })).toEqual({
      message: 'Le serveur met trop de temps à répondre. Réessayez dans un instant.',
      fieldErrors: {},
      status: 0,
    });
  });

  it('extracts field errors on 422 validation failure', () => {
    const parsed = parseApiError({
      response: {
        status: 422,
        data: {
          message: 'The given data was invalid.',
          errors: {
            email: ['Cette adresse est déjà utilisée.'],
            'answers.company': ['Le champ entreprise est requis.'],
          },
        },
      },
    });

    expect(parsed.status).toBe(422);
    expect(parsed.fieldErrors).toEqual({
      email: 'Cette adresse est déjà utilisée.',
      'answers.company': 'Le champ entreprise est requis.',
    });
  });

  it('maps 429, 403, and 500 responses to French messages', () => {
    expect(parseApiError({ response: { status: 429, data: {} } }).message).toContain('Trop de tentatives');
    expect(parseApiError({ response: { status: 429, data: {}, headers: { 'retry-after': '15' } } }).message).toContain('15 s');
    expect(parseApiError({ response: { status: 403, data: {} } }).message).toContain('autorisation');
    expect(parseApiError({ response: { status: 500, data: {} } }).message).toContain('Erreur du serveur');
  });
});

describe('translateRole and permissions matrix', () => {
  it('translates backend roles correctly to 3 user-facing roles', () => {
    expect(translateRole('owner')).toBe('organizer');
    expect(translateRole('admin')).toBe('organizer');
    expect(translateRole('event_manager')).toBe('organizer');
    expect(translateRole('checkin_staff')).toBe('checker');
    expect(translateRole('participant')).toBe('participant');
    expect(translateRole(null)).toBeNull();
    expect(translateRole(undefined)).toBeNull();
    expect(translateRole('unknown')).toBeNull();
  });

  it('grants full access to owner while restricting admin from org.delete', () => {
    expect(can('owner', 'org.delete')).toBe(true);
    expect(can('admin', 'org.delete')).toBe(false);
    expect(can('admin', 'members.write')).toBe(true);
    expect(can('event_manager', 'audit.view')).toBe(false);
  });

  it('restricts checker to scanning and reading operational resources only', () => {
    expect(can('checkin_staff', 'checkin.scan')).toBe(true);
    expect(can('checkin_staff', 'events.view')).toBe(true);
    expect(can('checkin_staff', 'events.write')).toBe(false);
    expect(can('checkin_staff', 'tickets.revoke')).toBe(false);
  });

  it('restricts participant and unknown roles safely (participant cannot access organizer events API)', () => {
    expect(can('participant', 'events.view')).toBe(false);
    expect(can('participant', 'checkin.scan')).toBe(false);
    expect(can(null, 'events.view')).toBe(false);
    expect(can(undefined, 'events.view')).toBe(false);
  });
});

describe('format helpers', () => {
  it('handles empty values and formats numbers/dates gracefully', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDateTime(undefined)).toBe('—');
    expect(formatNumber(null)).toBe('—');
    expect(formatNumber(1250)).toContain('1');
  });
});
