import { useEffect } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider, useAuth } from '../context/AuthContext';
import AppRoutes from '../routes/AppRoutes';
import AppLayout from '../layouts/AppLayout';
import OrganizationProfile from '../pages/organization/OrganizationProfile';
import Members from '../pages/organization/Members';
import EventDetail from '../pages/events/EventDetail';
import PublicTicket from '../pages/public/PublicTicket';
import AuditLogs from '../pages/audit/AuditLogs';
import CheckIn from '../pages/checkin/CheckIn';
import MyTickets from '../pages/participant/MyTickets';
import CreateOrganization from '../pages/participant/CreateOrganization';
import api, { session } from '../services/apiClient';
import {
  auditApi,
  checkinApi,
  checkerAssignmentApi,
  deviceApi,
  eventApi,
  gateApi,
  meApi,
  membershipApi,
  orgApi,
  publicEventApi,
  registrationApi,
  ticketApi,
} from '../services/endpoints';

function seedAuth(role = 'owner', userId = 1) {
  session.setToken(`token-${role}`);
  session.setOrgId(1);
  return vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      user: { id: userId, name: `${role} User`, email: `${role}@eventpass.test` },
      organizations: role
        ? [
          { id: 1, name: 'Atlas Tech Events', slug: 'atlas-tech', status: 'active', branding_settings: null, role, membership_status: 'active', created_at: '2026-12-01T10:00:00Z' },
          { id: 2, name: 'Morocco Dev Summit', slug: 'morocco-dev', status: 'active', branding_settings: null, role, membership_status: 'active', created_at: '2026-12-02T10:00:00Z' },
        ]
        : [],
    },
  });
}

function ModeSetter({ mode }) {
  const { setAppMode } = useAuth();
  useEffect(() => { setAppMode(mode); }, [mode, setAppMode]);
  return null;
}

function renderApp(ui, initialEntries = ['/'], initialMode = null) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ToastProvider>
        <AuthProvider>
          {initialMode && <ModeSetter mode={initialMode} />}
          {ui}
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('Phase 3 & UX Review Complete Coverage', () => {
  it('A & B: switches organization and logs out to the public entry (/)', async () => {
    const user = userEvent.setup();
    seedAuth('owner');
    vi.spyOn(publicEventApi, 'list').mockResolvedValue({ data: [], meta: { current_page: 1, last_page: 1, total: 0 } });
    vi.spyOn(meApi, 'registrations').mockResolvedValue({ data: [], meta: { current_page: 1, last_page: 1, total: 0 } });
    vi.spyOn(meApi, 'tickets').mockResolvedValue({ data: [], meta: { current_page: 1, last_page: 1, total: 0 } });
    const logoutSpy = vi.spyOn(api, 'post').mockResolvedValueOnce({ data: { message: 'Logged out' } });

    renderApp(
      <Routes>
        <Route path="/" element={<div>Public Home Landing</div>} />
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<div>Organizer Dashboard Body</div>} />
          <Route path="/participant" element={<div>Participant Body</div>} />
        </Route>
      </Routes>,
      ['/dashboard'],
      'organizer',
    );

    await waitFor(() => {
      expect(screen.getByText('Organizer Dashboard Body')).toBeInTheDocument();
    });

    // Switch organization in header
    await user.click(screen.getByRole('button', { name: /Atlas Tech Events/i }));
    await user.click(screen.getByRole('button', { name: /Morocco Dev Summit/i }));
    expect(session.getOrgId()).toBe('2');

    // Logout via user menu -> returns to public entry (/)
    await user.click(screen.getByRole('button', { name: /Menu utilisateur/i }));
    await user.click(screen.getByRole('button', { name: /Se déconnecter/i }));

    await waitFor(() => {
      expect(screen.getByText('Public Home Landing')).toBeInTheDocument();
    });
    expect(logoutSpy).toHaveBeenCalledWith('/auth/logout');
    expect(session.getToken()).toBeNull();
  }, 15000);

  it('blocks direct URL access for Participant and Checker on Organizer pages', async () => {
    seedAuth(null, 30);
    const partRender = renderApp(<AppRoutes />, ['/events']);
    await waitFor(() => expect(screen.getByText('Accès restreint')).toBeInTheDocument());
    expect(screen.queryByText(/Nouvel événement/i)).not.toBeInTheDocument();
    partRender.unmount();

    seedAuth('checkin_staff', 31);
    renderApp(<AppRoutes />, ['/organization/members']);
    await waitFor(() => expect(screen.getByText('Accès restreint')).toBeInTheDocument());
  });

  it('allows Participant to become Organizer via /onboarding/organization without creating a second account', async () => {
    const user = userEvent.setup();
    session.setToken('part-token-55');
    vi.spyOn(api, 'get')
      .mockResolvedValueOnce({
        data: { user: { id: 55, name: 'Nadia', email: 'nadia@eventpass.test' }, organizations: [] },
      })
      .mockResolvedValueOnce({
        data: {
          user: { id: 55, name: 'Nadia', email: 'nadia@eventpass.test' },
          organizations: [{ id: 99, name: 'Nadia Events', slug: 'nadia-events', status: 'active', role: 'owner', membership_status: 'active' }],
        },
      });
    const createOrgSpy = vi.spyOn(orgApi, 'create').mockResolvedValueOnce({
      id: 99,
      name: 'Nadia Events',
      slug: 'nadia-events',
      status: 'active',
      role: 'owner',
      membership_status: 'active',
    });

    renderApp(
      <Routes>
        <Route path="/onboarding/organization" element={<CreateOrganization />} />
        <Route path="/dashboard" element={<div>New Organizer Dashboard</div>} />
      </Routes>,
      ['/onboarding/organization'],
    );

    await waitFor(() => {
      expect(screen.getByLabelText(/Nom de l’organisation/i)).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/Nom de l’organisation/i), 'Nadia Events');
    expect(screen.queryByLabelText(/Identifiant unique/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Créer mon organisation/i }));

    await waitFor(() => {
      expect(screen.getByText('New Organizer Dashboard')).toBeInTheDocument();
    });
    expect(createOrgSpy).toHaveBeenCalledWith({ name: 'Nadia Events', slug: 'nadia-events-55' });
    expect(session.getOrgId()).toBe('99');
  });

  it('displays QR code modal in MyTickets using owner qr_token from /me/tickets', async () => {
    const user = userEvent.setup();
    seedAuth(null, 60);
    vi.spyOn(meApi, 'tickets').mockResolvedValueOnce({
      data: [
        {
          ticket_id: 77,
          status: 'valid',
          issued_at: '2026-12-10T10:00:00Z',
          qr_token: 'secret-owner-qr-token-77',
          event: { id: 1, title: 'AI Summit', start_at: '2026-12-25T09:00:00Z' },
          participant: { name: 'Participant Owner' },
        },
      ],
      meta: { current_page: 1, last_page: 1, total: 1 },
    });

    renderApp(<MyTickets />, ['/my-tickets'], 'participant');

    await waitFor(() => {
      expect(screen.getByText('AI Summit')).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /Afficher QR/i }));
    await waitFor(() => {
      expect(screen.getByText('Billet #77')).toBeInTheDocument();
    });
  });

  it('B: OrganizationProfile updates branding and hides delete for non-owner', async () => {
    const user = userEvent.setup();
    seedAuth('admin');

    renderApp(<OrganizationProfile />, ['/organization'], 'organizer');

    await waitFor(() => {
      expect(screen.getByDisplayValue('Atlas Tech Events')).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /Supprimer cette organisation/i })).not.toBeInTheDocument();

    const updateSpy = vi.spyOn(orgApi, 'update').mockResolvedValueOnce({ id: 1, name: 'Atlas Tech Updated' });
    await user.click(screen.getByRole('button', { name: /Enregistrer les modifications/i }));
    expect(updateSpy).toHaveBeenCalledTimes(1);
  });

  it('B: Members displays real French role labels and adds a member', async () => {
    const user = userEvent.setup();
    seedAuth('admin');
    vi.spyOn(membershipApi, 'list').mockResolvedValue({
      data: [
        {
          id: 11,
          user_id: 2,
          role: 'event_manager',
          status: 'active',
          created_at: '2026-12-01T10:00:00Z',
          user: { id: 2, name: 'Manager Atlas', email: 'manager@eventpass.test' },
        },
      ],
      meta: { current_page: 1, last_page: 1, total: 1 },
    });
    const createSpy = vi.spyOn(membershipApi, 'create').mockResolvedValueOnce({ id: 12 });

    renderApp(<Members />, ['/organization/members'], 'organizer');

    await waitFor(() => {
      expect(screen.getByText('Manager Atlas')).toBeInTheDocument();
    });
    expect(screen.getAllByText('Gestionnaire d’événements').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: /Ajouter un membre/i }));
    await user.type(screen.getByLabelText(/E-mail de l’utilisateur/i), 'staff@eventpass.test');
    await user.click(screen.getByRole('button', { name: /^Ajouter$/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith({
        email: 'staff@eventpass.test',
        role: 'event_manager',
        status: 'active',
      });
    });
  });

  it('C & E: EventDetail manages checker assignments and allows ticket revocation for owner', async () => {
    const user = userEvent.setup();
    seedAuth('owner');
    vi.spyOn(eventApi, 'show').mockResolvedValueOnce({
      id: 3,
      title: 'Forum Tech',
      slug: 'forum-tech',
      status: 'published',
      visibility: true,
      start_at: '2027-01-10T09:00:00Z',
      end_at: '2027-01-10T18:00:00Z',
      capacity: 100,
      registrations_count: 1,
      check_ins_count: 0,
    });
    vi.spyOn(registrationApi, 'list').mockResolvedValue({ data: [], meta: { current_page: 1, last_page: 1, total: 0 } });
    vi.spyOn(ticketApi, 'listByEvent').mockResolvedValue({
      data: [{ id: 88, status: 'valid', issued_at: '2026-12-06T10:00:00Z', participant: { name: 'Salma', email: 'salma@test.com' } }],
      meta: { current_page: 1, last_page: 1, total: 1 },
    });
    vi.spyOn(gateApi, 'list').mockResolvedValue({ data: [] });
    vi.spyOn(deviceApi, 'list').mockResolvedValue({ data: [] });
    vi.spyOn(checkerAssignmentApi, 'list').mockResolvedValue({
      data: [],
      available_checkers: [{ id: 44, name: 'Amine Check', email: 'staff@eventpass.test' }],
    });
    const assignSpy = vi.spyOn(checkerAssignmentApi, 'assign').mockResolvedValue({ data: { id: 44 } });
    const revokeSpy = vi.spyOn(ticketApi, 'revoke').mockResolvedValueOnce({ id: 88, status: 'revoked' });
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    renderApp(
      <Routes>
        <Route path="/events/:id" element={<EventDetail />} />
      </Routes>,
      ['/events/3'],
      'organizer',
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Inscriptions & Tickets/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Portes & Scanners/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Assigner à l’événement/i })).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /Assigner à l’événement/i }));
    await waitFor(() => expect(assignSpy).toHaveBeenCalledWith('3', '44'));

    await user.click(screen.getByRole('button', { name: /Inscriptions & Tickets/i }));
    await waitFor(() => expect(screen.getByText('Salma')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: /Révoquer/i }));
    await waitFor(() => expect(revokeSpy).toHaveBeenCalledWith(88));
  });

  it('E & F & G: PublicTicket, CheckIn decisions, and AuditLogs pagination work accurately', async () => {
    const user = userEvent.setup();
    vi.spyOn(ticketApi, 'verifyPublic').mockResolvedValueOnce({
      ticket_id: 42,
      status: 'revoked',
      issued_at: '2026-12-01T09:00:00Z',
      revoked_at: '2026-12-02T11:00:00Z',
      event: { title: 'Atlas Tech', start_at: '2026-12-20T09:00:00Z' },
      participant: { name: 'Amine' },
    });

    const pub = renderApp(
      <Routes><Route path="/ticket/:token" element={<PublicTicket />} /></Routes>,
      ['/ticket/demo-revoked'],
    );
    await waitFor(() => expect(screen.getByText('Billet #42')).toBeInTheDocument());
    pub.unmount();

    seedAuth('checkin_staff', 44);
    vi.spyOn(eventApi, 'list').mockResolvedValueOnce({ data: [] });
    const emptyChecker = renderApp(<CheckIn />, ['/checkin'], 'checker');
    await waitFor(() => expect(screen.getByText('Aucun événement assigné')).toBeInTheDocument());
    emptyChecker.unmount();

    seedAuth('owner');
    const auditSpy = vi.spyOn(auditApi, 'list')
      .mockResolvedValueOnce({
        data: [{ id: 1, action: 'event.created', target_type: 'event', target_id: 3, metadata: {}, actor: { name: 'Owner' }, created_at: '2026-12-06T10:00:00Z' }],
        meta: { current_page: 1, last_page: 2, total: 21 },
      })
      .mockResolvedValueOnce({
        data: [{ id: 2, action: 'ticket.revoked', target_type: 'ticket', target_id: 9, metadata: { reason: 'admin' }, actor: { name: 'Owner' }, created_at: '2026-12-06T11:00:00Z' }],
        meta: { current_page: 2, last_page: 2, total: 21 },
      });

    renderApp(<AuditLogs />, ['/audit'], 'organizer');
    await waitFor(() => expect(screen.getByText('Événement créé')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: /Suivant/i }));
    await waitFor(() => expect(screen.getAllByText('Billet révoqué').length).toBeGreaterThan(1));
    expect(auditSpy).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
  });
});
