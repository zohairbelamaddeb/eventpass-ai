import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ShieldAlert, ArrowRightLeft } from 'lucide-react';
import { useAuth, getWorkspaceLandingRoute, resolvePostAuthTarget } from '../context/AuthContext';
import { can, WORKSPACE_LABELS } from '../utils/permissions';
import { Skeleton } from '../components/ui/States';
import Button from '../components/ui/Button';

export function ProtectedRoute() {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas p-6">
        <div className="w-full max-w-md space-y-4">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-40 w-full" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
}

export function GuestRoute() {
  const { isAuthenticated, loading, appMode } = useAuth();
  const location = useLocation();

  if (loading) return null;
  if (isAuthenticated) {
    const target = resolvePostAuthTarget(location.state?.from, appMode);
    return <Navigate to={target} replace />;
  }
  return <Outlet />;
}

export function RoleGuard({ permission, workspaces, children }) {
  const { activeRole, activeOrg, appMode, canOrganize, canCheckin, landingRoute, switchWorkspace } = useAuth();
  const navigate = useNavigate();

  // Vérification de l'espace actif (isolation stricte Participant / Organisateur / Checker)
  if (workspaces && !workspaces.includes(appMode)) {
    const availableTargetWorkspace = workspaces.find((ws) => (
      (ws === 'organizer' && canOrganize)
      || (ws === 'checker' && canCheckin)
      || ws === 'participant'
    ));
    const targetWorkspace = appMode === 'organizer' && availableTargetWorkspace === 'participant'
      ? null
      : availableTargetWorkspace;

    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-100">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h2 className="font-display text-xl font-bold">
          {targetWorkspace ? 'Changement d’espace requis' : 'Accès restreint'}
        </h2>
        <p className="mt-2 text-sm text-muted">
          {targetWorkspace
            ? `Cette page appartient à l’espace ${WORKSPACE_LABELS[targetWorkspace]}. Votre espace actif actuel est ${WORKSPACE_LABELS[appMode]}.`
            : 'Votre compte ne dispose pas des autorisations requises pour accéder à cet espace.'}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          {targetWorkspace && (
            <Button
              icon={ArrowRightLeft}
              onClick={() => switchWorkspace(targetWorkspace)}
            >
              Passer à l’espace {WORKSPACE_LABELS[targetWorkspace]}
            </Button>
          )}
          <Link to={landingRoute}>
            <Button variant="secondary">Retour à mon espace</Button>
          </Link>
        </div>
      </div>
    );
  }

  // Routes organisationnelles (Organisateur ou Checker)
  if (permission) {
    if (!activeOrg) {
      return (
        <div className="card mx-auto max-w-lg p-8 text-center">
          <h2 className="font-display text-xl font-bold">Aucune organisation active</h2>
          <p className="mt-2 text-sm text-muted">Créez ou sélectionnez une organisation pour accéder à cette section.</p>
          <div className="mt-5 flex justify-center gap-3">
            <Button onClick={() => navigate('/onboarding/organization')}>Créer mon organisation</Button>
            <Button variant="secondary" onClick={() => navigate(getWorkspaceLandingRoute('participant'))}>
              Espace Participant
            </Button>
          </div>
        </div>
      );
    }

    if (!can(activeRole, permission)) {
      return (
        <div className="card mx-auto max-w-lg p-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-100">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h2 className="font-display text-xl font-bold">Accès restreint</h2>
          <p className="mt-2 text-sm text-muted">Votre rôle actuel dans cette organisation ne permet pas d’accéder à cette page.</p>
          <div className="mt-5">
            <Link to={landingRoute}>
              <Button variant="secondary">Retour à mon espace</Button>
            </Link>
          </div>
        </div>
      );
    }
  }

  return children;
}
