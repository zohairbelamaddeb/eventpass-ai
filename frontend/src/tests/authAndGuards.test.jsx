import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider } from '../context/AuthContext';
import { GuestRoute, ProtectedRoute, RoleGuard } from '../routes/ProtectedRoute';
import Login from '../pages/auth/Login';
import Register from '../pages/auth/Register';
import api, { session, SESSION_EXPIRED_EVENT } from '../services/apiClient';

function renderWithApp(initialEntries, routesJsx) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ToastProvider>
        <AuthProvider>{routesJsx}</AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('Authentication, Redirection Rules & Route Guards', () => {
  it('redirects unauthenticated users to /login via ProtectedRoute', () => {
    renderWithApp(
      ['/events'],
      <Routes>
        <Route path="/login" element={<div>Login Page</div>} />
        <Route element={<ProtectedRoute />}>
          <Route path="/events" element={<div>Private Events</div>} />
        </Route>
      </Routes>,
    );

    expect(screen.getByText('Login Page')).toBeInTheDocument();
  });

  it('redirects already authenticated owner from /login to /dashboard via GuestRoute', async () => {
    session.setToken('active-token');
    session.setOrgId(1);
    vi.spyOn(api, 'get').mockResolvedValueOnce({
      data: {
        user: { id: 1, name: 'Owner User', email: 'owner@eventpass.test' },
        organizations: [{ id: 1, name: 'Atlas Tech', status: 'active', role: 'owner', membership_status: 'active' }],
      },
    });

    renderWithApp(
      ['/login'],
      <Routes>
        <Route path="/dashboard" element={<div>Dashboard Screen</div>} />
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<Login />} />
        </Route>
      </Routes>,
    );

    await waitFor(() => {
      expect(screen.getByText('Dashboard Screen')).toBeInTheDocument();
    });
  });

  it('handles 422 validation errors and redirects Participant-only login to /participant', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'post')
      .mockRejectedValueOnce({
        response: {
          status: 422,
          data: { message: 'Validation error', errors: { email: ['Identifiants invalides.'] } },
        },
      })
      .mockResolvedValueOnce({
        data: {
          access_token: 'tok-part',
          user: { id: 11, name: 'Participant User', email: 'part@eventpass.test' },
          organizations: [],
        },
      });

    renderWithApp(
      ['/login'],
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/participant" element={<div>Participant Home</div>} />
        <Route path="/dashboard" element={<div>Organizer Dashboard</div>} />
        <Route path="/checkin" element={<div>Checker Interface</div>} />
      </Routes>,
    );

    await user.type(screen.getByLabelText(/Adresse e-mail/i), 'bad@email');
    await user.type(screen.getByLabelText(/Mot de passe/i), 'Password123!');
    await user.click(screen.getByRole('button', { name: /Se connecter/i }));
    await waitFor(() => expect(screen.getByText('Identifiants invalides.')).toBeInTheDocument());

    await user.clear(screen.getByLabelText(/Adresse e-mail/i));
    await user.type(screen.getByLabelText(/Adresse e-mail/i), 'part@eventpass.test');
    await user.click(screen.getByRole('button', { name: /Se connecter/i }));
    await waitFor(() => expect(screen.getByText('Participant Home')).toBeInTheDocument());
    expect(session.getToken()).toBe('tok-part');
    expect(session.getOrgId()).toBeNull();
  }, 15000);

  it('redirects Organizer login to /dashboard and Checker login to /checker', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'post')
      .mockResolvedValueOnce({
        data: {
          access_token: 'tok-org',
          user: { id: 12, name: 'Manager User', email: 'mgr@eventpass.test' },
          organizations: [{ id: 10, name: 'Atlas Tech', status: 'active', role: 'event_manager', membership_status: 'active' }],
        },
      })
      .mockResolvedValueOnce({
        data: {
          access_token: 'tok-chk',
          user: { id: 13, name: 'Checker User', email: 'chk@eventpass.test' },
          organizations: [{ id: 10, name: 'Atlas Tech', status: 'active', role: 'checkin_staff', membership_status: 'active' }],
        },
      });

    const r2 = renderWithApp(
      ['/login'],
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/participant" element={<div>Participant Home</div>} />
        <Route path="/dashboard" element={<div>Organizer Dashboard</div>} />
      </Routes>,
    );
    await user.type(screen.getByLabelText(/Adresse e-mail/i), 'mgr@eventpass.test');
    await user.type(screen.getByLabelText(/Mot de passe/i), 'Password123!');
    await user.click(screen.getByRole('button', { name: /Se connecter/i }));
    await waitFor(() => expect(screen.getByText('Organizer Dashboard')).toBeInTheDocument());
    expect(session.getOrgId()).toBe('10');
    r2.unmount();

    renderWithApp(
      ['/login'],
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/checker" element={<div>Checker Interface</div>} />
        <Route path="/dashboard" element={<div>Organizer Dashboard</div>} />
      </Routes>,
    );
    await user.type(screen.getByLabelText(/Adresse e-mail/i), 'chk@eventpass.test');
    await user.type(screen.getByLabelText(/Mot de passe/i), 'Password123!');
    await user.click(screen.getByRole('button', { name: /Se connecter/i }));
    await waitFor(() => expect(screen.getByText('Checker Interface')).toBeInTheDocument());
  }, 15000);

  it('registers Participant without organization fields and redirects Organizer to onboarding without Checker option', async () => {
    const user = userEvent.setup();
    const postSpy = vi.spyOn(api, 'post')
      .mockResolvedValueOnce({
        data: {
          access_token: 'part-tok-1',
          user: { id: 20, name: 'Amira', email: 'amira@eventpass.test' },
          organizations: [],
        },
      })
      .mockResolvedValueOnce({
        data: {
          access_token: 'org-tok-2',
          user: { id: 21, name: 'Yassine', email: 'yassine@eventpass.test' },
          organizations: [],
        },
      });

    const first = renderWithApp(
      ['/register'],
      <Routes>
        <Route path="/register" element={<Register />} />
        <Route path="/participant" element={<div>Participant Home</div>} />
        <Route path="/onboarding/organization" element={<div>Org Onboarding</div>} />
      </Routes>,
    );

    // Checker access is granted by an organizer, not selected during registration.
    expect(screen.getAllByRole('radio')).toHaveLength(2);
    expect(screen.queryByRole('radio', { name: /agent de contrôle/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Nom de l’organisation/i)).not.toBeInTheDocument();

    // Register as Participant
    await user.type(screen.getByLabelText(/Nom complet/i), 'Amira');
    await user.type(screen.getByLabelText(/Adresse e-mail/i), 'amira@eventpass.test');
    await user.type(screen.getByLabelText(/Mot de passe/i), 'Password123!');
    await user.click(screen.getByRole('button', { name: /Créer mon compte/i }));

    await waitFor(() => expect(screen.getByText('Participant Home')).toBeInTheDocument());
    expect(postSpy).toHaveBeenCalledWith('/auth/register', {
      name: 'Amira',
      email: 'amira@eventpass.test',
      password: 'Password123!',
      account_purpose: 'participant',
    });
    first.unmount();

    // Register as Organizer -> redirects to /onboarding/organization
    renderWithApp(
      ['/register'],
      <Routes>
        <Route path="/register" element={<Register />} />
        <Route path="/participant" element={<div>Participant Home</div>} />
        <Route path="/onboarding/organization" element={<div>Org Onboarding</div>} />
      </Routes>,
    );

    await user.click(screen.getByRole('radio', { name: /Organiser des événements/i }));
    await user.click(screen.getByRole('button', { name: /Continuer vers mon organisation/i }));
    expect(screen.getByText('Le nom de l’organisation est obligatoire.')).toBeInTheDocument();
    expect(postSpy).toHaveBeenCalledTimes(1);
    await user.type(screen.getByLabelText(/Nom de l’organisation/i), 'Yassine Events');
    await user.type(screen.getByLabelText(/Nom complet/i), 'Yassine');
    await user.type(screen.getByLabelText(/Adresse e-mail/i), 'yassine@eventpass.test');
    await user.type(screen.getByLabelText(/Mot de passe/i), 'Password123!');
    await user.click(screen.getByRole('button', { name: /Continuer vers mon organisation/i }));

    await waitFor(() => expect(screen.getByText('Org Onboarding')).toBeInTheDocument());
    expect(postSpy).toHaveBeenLastCalledWith('/auth/register', {
      name: 'Yassine',
      email: 'yassine@eventpass.test',
      password: 'Password123!',
      account_purpose: 'organizer',
      organization_name: 'Yassine Events',
    });
  }, 15000);

  it('enforces RoleGuard workspace and permission isolation and handles session expiration', async () => {
    session.setToken('staff-token');
    session.setOrgId(1);
    vi.spyOn(api, 'get').mockResolvedValueOnce({
      data: {
        user: { id: 9, name: 'Staff User', email: 'staff@eventpass.test' },
        organizations: [{ id: 1, name: 'Atlas Tech', status: 'active', role: 'checkin_staff', membership_status: 'active' }],
      },
    });

    renderWithApp(
      ['/audit'],
      <Routes>
        <Route path="/login" element={<div>Login Redirected</div>} />
        <Route element={<ProtectedRoute />}>
          <Route
            path="/audit"
            element={(
              <RoleGuard workspaces={['organizer']} permission="audit.view">
                <div>Secret Audit</div>
              </RoleGuard>
            )}
          />
        </Route>
      </Routes>,
    );

    await waitFor(() => {
      expect(screen.getByText('Accès restreint')).toBeInTheDocument();
    });
    expect(screen.queryByText('Secret Audit')).not.toBeInTheDocument();

    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    await waitFor(() => {
      expect(screen.getByText('Login Redirected')).toBeInTheDocument();
    });
  });
});
