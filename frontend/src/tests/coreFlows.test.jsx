import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider } from '../context/AuthContext';
import AppRoutes from '../routes/AppRoutes';
import PublicEvents from '../pages/public/PublicEvents';
import PublicEventRegister from '../pages/public/PublicEventRegister';
import EventsList from '../pages/events/EventsList';
import FormBuilder from '../pages/events/FormBuilder';
import CheckIn from '../pages/checkin/CheckIn';
import Stats from '../pages/analytics/Stats';
import api, { session } from '../services/apiClient';
import { checkinApi, deviceApi, eventApi, formApi, gateApi, publicEventApi } from '../services/endpoints';

function renderWithProviders(ui, initialEntries = ['/']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ToastProvider>
        <AuthProvider>{ui}</AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('Core EventPass User Flows', () => {
  it('renders public events list on / without auth, supports filters, and retries cleanly on error', async () => {
    const user = userEvent.setup();
    const listSpy = vi.spyOn(publicEventApi, 'list')
      .mockRejectedValueOnce({ response: { status: 500, data: {} } })
      .mockResolvedValueOnce({
        data: [
          {
            id: 1,
            title: 'Atlas Tech Conference',
            start_at: '2026-12-20T09:00:00Z',
            end_at: '2026-12-20T18:00:00Z',
            capacity: 100,
            remaining_capacity: 42,
            description: 'Conférence annuelle',
          },
          {
            id: 2,
            title: 'Full Workshop',
            start_at: '2026-12-21T09:00:00Z',
            end_at: '2026-12-21T18:00:00Z',
            capacity: 10,
            remaining_capacity: 0,
            description: 'Complet',
          },
        ],
        meta: { current_page: 1, last_page: 1, total: 2 },
      });

    renderWithProviders(<PublicEvents />, ['/']);

    await waitFor(() => {
      expect(screen.getByText(/Un problème est survenu/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Réessayer/i }));

    await waitFor(() => {
      expect(screen.getByText('Atlas Tech Conference')).toBeInTheDocument();
    });
    expect(screen.getByText('Full Workshop')).toBeInTheDocument();
    expect(listSpy).toHaveBeenCalledTimes(2);

    await user.selectOptions(screen.getByLabelText(/Filtrer par disponibilité/i), 'available');
    expect(screen.queryByText('Full Workshop')).not.toBeInTheDocument();
  });

  it('allows guest to view event details, enforces login before registering, and returns to event after login', async () => {
    const user = userEvent.setup();
    vi.spyOn(publicEventApi, 'show').mockResolvedValue({
      id: 7,
      title: 'Morocco Dev Summit',
      start_at: '2026-12-22T09:00:00Z',
      end_at: '2026-12-22T17:00:00Z',
      remaining_capacity: 15,
    });
    vi.spyOn(formApi, 'getPublic').mockResolvedValue({
      schema_json: {
        fields: [
          { name: 'company', label: 'Entreprise', type: 'text', required: true },
        ],
      },
    });
    vi.spyOn(api, 'post').mockResolvedValueOnce({
      data: {
        access_token: 'part-tok-77',
        user: { id: 50, name: 'Youssef', email: 'youssef@test.com' },
        organizations: [],
      },
    });
    vi.spyOn(publicEventApi, 'register')
      .mockRejectedValueOnce({
        response: {
          status: 422,
          data: { message: 'Validation failed', errors: { 'answers.company': ['Champ entreprise requis.'] } },
        },
      })
      .mockResolvedValueOnce({
        registration: { id: 101, status: 'confirmed' },
        ticket_token: 'eventpass-demo-valid-ticket-999',
      });

    renderWithProviders(<AppRoutes />, ['/e/7']);

    // Guest sees event details and auth gate instead of anonymous submission form
    await waitFor(() => {
      expect(screen.getByText('Morocco Dev Summit')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Se connecter pour s’inscrire/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Confirmer mon inscription/i })).not.toBeInTheDocument();

    // Click Login CTA -> authenticate -> returns directly to /e/7?register=1
    await user.click(screen.getByRole('button', { name: /Se connecter pour s’inscrire/i }));
    await waitFor(() => expect(screen.getByLabelText(/Adresse e-mail/i)).toBeInTheDocument());

    await user.type(screen.getByLabelText(/Adresse e-mail/i), 'youssef@test.com');
    await user.type(screen.getByLabelText(/Mot de passe/i), 'Password123!');
    await user.click(screen.getByRole('button', { name: /Se connecter/i }));

    // Back at event registration form with prefilled user info
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Confirmer mon inscription/i })).toBeInTheDocument();
    });
    expect(screen.getByLabelText(/Nom complet/i)).toHaveValue('Youssef');
    expect(screen.getByLabelText(/Adresse e-mail/i)).toHaveValue('youssef@test.com');

    await user.click(screen.getByRole('button', { name: /Confirmer mon inscription/i }));
    await waitFor(() => {
      expect(screen.getByText('Champ entreprise requis.')).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/Entreprise/i), 'EventPass Labs');
    await user.click(screen.getByRole('button', { name: /Confirmer mon inscription/i }));

    await waitFor(() => {
      expect(screen.getByText('Inscription confirmée')).toBeInTheDocument();
    });
    expect(screen.getByText('eventpass-demo-valid-ticket-999')).toBeInTheDocument();
  }, 15000);

  it('hides event creation for checkin_staff in EventsList', async () => {
    session.setToken('staff-tok');
    session.setOrgId(1);
    vi.spyOn(api, 'get').mockResolvedValueOnce({
      data: {
        user: { id: 4, name: 'Staff', email: 'staff@eventpass.test' },
        organizations: [{ id: 1, name: 'Atlas Tech', status: 'active', role: 'checkin_staff', membership_status: 'active' }],
      },
    });
    vi.spyOn(eventApi, 'list').mockResolvedValueOnce({
      data: [
        {
          id: 1,
          title: 'Keynote Atlas',
          status: 'published',
          visibility: true,
          start_at: '2026-12-20T09:00:00Z',
          end_at: '2026-12-20T12:00:00Z',
          capacity: 200,
          registrations_count: 10,
          check_ins_count: 4,
        },
      ],
      meta: { current_page: 1, last_page: 1, total: 1 },
    });

    renderWithProviders(<EventsList />, ['/events']);

    await waitFor(() => {
      expect(screen.getByText('Keynote Atlas')).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /Nouvel événement/i })).not.toBeInTheDocument();
  });

  it('handles valid scan and prevents double check-in in CheckIn terminal', async () => {
    const user = userEvent.setup();
    vi.spyOn(eventApi, 'list').mockResolvedValueOnce({
      data: [{ id: 5, title: 'Conférence IA' }],
    });
    vi.spyOn(gateApi, 'list').mockResolvedValue({ data: [{ id: 2, name: 'Entrée Nord' }] });
    vi.spyOn(deviceApi, 'list').mockResolvedValue({ data: [{ id: 8, gate_id: 2, device_label: 'Scanner #1', status: 'active' }] });
    vi.spyOn(checkinApi, 'history').mockResolvedValue({ data: [] });
    vi.spyOn(checkinApi, 'scan')
      .mockResolvedValueOnce({
        message: 'Access granted.',
        data: { participant: { name: 'Kenza Benali' } },
      })
      .mockRejectedValueOnce({
        response: { status: 400, data: { message: 'Ticket has already been used (Double check-in prevented).' } },
      });

    renderWithProviders(<CheckIn />, ['/checkin']);

    await waitFor(() => {
      expect(screen.getByText('Conférence IA')).toBeInTheDocument();
    });

    const input = screen.getByLabelText(/Jeton QR/i);
    await user.type(input, 'eventpass-demo-valid-ticket-001');
    await user.click(screen.getByRole('button', { name: /Vérifier et valider l’entrée/i }));

    await waitFor(() => {
      expect(screen.getByText('Accès autorisé')).toBeInTheDocument();
    });
    expect(screen.getByText('Kenza Benali')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Jeton QR/i), 'eventpass-demo-valid-ticket-001');
    await user.click(screen.getByRole('button', { name: /Vérifier et valider l’entrée/i }));

    await waitFor(() => {
      expect(screen.getByText('Déjà utilisé')).toBeInTheDocument();
    });
  });

  it('does not expose /ui-kit route in AppRoutes', async () => {
    session.setToken('owner-tok');
    session.setOrgId(1);
    vi.spyOn(api, 'get').mockResolvedValueOnce({
      data: {
        user: { id: 1, name: 'Owner', email: 'owner@eventpass.test' },
        organizations: [{ id: 1, name: 'Atlas Tech', status: 'active', role: 'owner', membership_status: 'active' }],
      },
    });

    renderWithProviders(<AppRoutes />, ['/ui-kit']);

    await waitFor(() => {
      expect(screen.getByText('Page introuvable')).toBeInTheDocument();
    });
  });

  it('validates duplicate keys in FormBuilder before submitting', async () => {
    const user = userEvent.setup();
    vi.spyOn(formApi, 'getManage').mockResolvedValueOnce({
      schema_json: {
        fields: [
          { name: 'company', label: 'Entreprise', type: 'text', required: true },
        ],
      },
    });
    const saveSpy = vi.spyOn(formApi, 'save');

    renderWithProviders(<FormBuilder eventId={5} canEdit />, ['/events/5']);

    await waitFor(() => {
      expect(screen.getByDisplayValue('company')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Ajouter un champ/i }));
    const keyInputs = screen.getAllByLabelText(/Clé technique/i);
    await user.clear(keyInputs[1]);
    await user.type(keyInputs[1], 'company');
    await user.click(screen.getByRole('button', { name: /Enregistrer le schéma/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/utilisée plusieurs fois/i);
    });
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('keeps event selector visible and retries loadStats on stats failure in Stats page', async () => {
    const user = userEvent.setup();
    vi.spyOn(eventApi, 'list').mockResolvedValueOnce({
      data: [{ id: 9, title: 'Forum Dev' }],
    });
    const statsSpy = vi.spyOn(eventApi, 'stats')
      .mockRejectedValueOnce({ response: { status: 500, data: {} } })
      .mockResolvedValueOnce({
        event_title: 'Forum Dev',
        total_registrations: 25,
        confirmed_registrations: 24,
        cancelled_registrations: 1,
        total_check_ins: 18,
        failed_check_ins: 2,
        attendance_rate: '72%',
        capacity: 100,
        remaining_capacity: 75,
      });

    renderWithProviders(<Stats />, ['/stats']);

    await waitFor(() => {
      expect(screen.getByText(/Un problème est survenu/i)).toBeInTheDocument();
    });
    expect(screen.getByLabelText(/Sélectionner un événement/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Réessayer/i }));

    await waitFor(() => {
      expect(screen.getByText('72%')).toBeInTheDocument();
    });
    expect(statsSpy).toHaveBeenCalledTimes(2);
  });
});
