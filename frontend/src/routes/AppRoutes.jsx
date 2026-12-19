import { Suspense, lazy } from 'react';
import { Routes, Route } from 'react-router-dom';
import AppLayout from '../layouts/AppLayout';
import AuthLayout from '../layouts/AuthLayout';
import PublicLayout from '../layouts/PublicLayout';
import { GuestRoute, ProtectedRoute, RoleGuard } from './ProtectedRoute';
import { Skeleton } from '../components/ui/States';
import Login from '../pages/auth/Login';
import Register from '../pages/auth/Register';
import PublicEvents from '../pages/public/PublicEvents';
import PublicEventRegister from '../pages/public/PublicEventRegister';
import PublicTicket from '../pages/public/PublicTicket';
import NotFound from '../pages/misc/NotFound';

const Dashboard = lazy(() => import('../pages/dashboard/Dashboard'));
const OrganizationProfile = lazy(() => import('../pages/organization/OrganizationProfile'));
const Members = lazy(() => import('../pages/organization/Members'));
const EventsList = lazy(() => import('../pages/events/EventsList'));
const EventDetail = lazy(() => import('../pages/events/EventDetail'));
const Participants = lazy(() => import('../pages/participants/Participants'));
const CheckIn = lazy(() => import('../pages/checkin/CheckIn'));
const CheckerDashboard = lazy(() => import('../pages/checkin/CheckerDashboard'));
const Stats = lazy(() => import('../pages/analytics/Stats'));
const AuditLogs = lazy(() => import('../pages/audit/AuditLogs'));
const ParticipantDashboard = lazy(() => import('../pages/participant/ParticipantDashboard'));
const UserProfile = lazy(() => import('../pages/participant/UserProfile'));
const MyRegistrations = lazy(() => import('../pages/participant/MyRegistrations'));
const MyTickets = lazy(() => import('../pages/participant/MyTickets'));
const CreateOrganization = lazy(() => import('../pages/participant/CreateOrganization'));
const ScannerEntry = lazy(() => import('../pages/checkin/ScannerEntry'));

function PageFallback() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-10 w-56" />
      <Skeleton className="h-64 w-full rounded-2xl" />
    </div>
  );
}

export default function AppRoutes() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<PublicEvents />} />
          <Route path="/explore" element={<PublicEvents />} />
          <Route path="/e/:id" element={<PublicEventRegister />} />
          <Route path="/ticket/:token" element={<PublicTicket />} />
          <Route path="/scanner" element={<ScannerEntry />} />
        </Route>

        <Route element={<GuestRoute />}>
          <Route element={<AuthLayout />}>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            {/* Espace Participant */}
            <Route
              path="/participant"
              element={<RoleGuard workspaces={['participant']}><ParticipantDashboard /></RoleGuard>}
            />
            <Route
              path="/my-registrations"
              element={<RoleGuard workspaces={['participant']}><MyRegistrations /></RoleGuard>}
            />
            <Route
              path="/my-tickets"
              element={<RoleGuard workspaces={['participant']}><MyTickets /></RoleGuard>}
            />
            <Route path="/profile" element={<UserProfile />} />
            <Route path="/onboarding/organization" element={<CreateOrganization />} />
            <Route path="/create-organization" element={<CreateOrganization />} />

            {/* Espace Organisateur unifié */}
            <Route
              path="/dashboard"
              element={<RoleGuard workspaces={['organizer']} permission="stats.view"><Dashboard /></RoleGuard>}
            />
            <Route
              path="/events"
              element={<RoleGuard workspaces={['organizer']} permission="events.view"><EventsList /></RoleGuard>}
            />
            <Route
              path="/events/:id"
              element={<RoleGuard workspaces={['organizer']} permission="events.view"><EventDetail /></RoleGuard>}
            />
            <Route
              path="/participants"
              element={<RoleGuard workspaces={['organizer']} permission="participants.view"><Participants /></RoleGuard>}
            />
            <Route
              path="/organization"
              element={<RoleGuard workspaces={['organizer']} permission="org.update"><OrganizationProfile /></RoleGuard>}
            />
            <Route
              path="/organization/members"
              element={<RoleGuard workspaces={['organizer']} permission="members.view"><Members /></RoleGuard>}
            />
            <Route
              path="/stats"
              element={<RoleGuard workspaces={['organizer']} permission="stats.view"><Stats /></RoleGuard>}
            />
            <Route
              path="/audit"
              element={<RoleGuard workspaces={['organizer']} permission="audit.view"><AuditLogs /></RoleGuard>}
            />

            {/* Contrôle d'accès (Organisateur & Checker) */}
            <Route
              path="/checker"
              element={<RoleGuard workspaces={['checker']} permission="events.view"><CheckerDashboard /></RoleGuard>}
            />
            <Route
              path="/checkin"
              element={<RoleGuard workspaces={['organizer', 'checker']} permission="checkin.scan"><CheckIn /></RoleGuard>}
            />

            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
}
