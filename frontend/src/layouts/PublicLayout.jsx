import { Link, Outlet, useLocation } from 'react-router-dom';
import { LogIn, LogOut, ScanLine, UserPlus } from 'lucide-react';
import Logo from '../components/domain/Logo';
import { useAuth } from '../context/AuthContext';
import { WORKSPACE_LABELS } from '../utils/permissions';

export default function PublicLayout() {
  const { isAuthenticated, landingRoute, appMode, logout } = useAuth();
  const { pathname } = useLocation();
  const isEventCatalogPage = pathname === '/' || pathname === '/explore';
  const isBrandedPage = isEventCatalogPage || pathname === '/scanner';

  return (
    <div className={`min-h-screen ${isBrandedPage ? 'bg-indigo-600' : 'bg-canvas'}`}>
      <header className={`sticky top-0 z-20 border-b backdrop-blur ${isBrandedPage ? 'border-white/10 bg-indigo-700/95' : 'border-line bg-white/95'}`}>
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/"><Logo light={isBrandedPage} /></Link>

          <nav className="flex items-center gap-2 sm:gap-3 text-sm font-medium">
            <Link to="/explore" className={`rounded-xl px-3 py-2 transition ${isBrandedPage ? 'text-white/75 hover:bg-white/10 hover:text-white' : 'text-muted hover:bg-canvas hover:text-ink'}`}>
              Événements
            </Link>
            <Link to="/scanner" className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 font-semibold transition ${pathname === '/scanner' ? 'bg-white/15 text-white' : isBrandedPage ? 'text-white/85 hover:bg-white/10 hover:text-white' : 'text-brand-600 hover:bg-brand-50'}`}>
              <ScanLine className="h-4 w-4" /><span>Scanner</span>
            </Link>

            {isAuthenticated ? (
              <>
                <Link
                  to={landingRoute}
                  className={`rounded-xl px-3.5 py-2 font-semibold transition ${isBrandedPage ? 'bg-white/10 text-white hover:bg-white/15' : 'bg-brand-50 text-brand-600 hover:bg-brand-100'}`}
                >
                  Espace {WORKSPACE_LABELS[appMode] || 'Personnel'}
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  aria-label="Se déconnecter"
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 transition ${isBrandedPage ? 'text-rose-200 hover:bg-white/10 hover:text-white' : 'text-rose-600 hover:bg-rose-50'}`}
                >
                  <LogOut className="h-4 w-4" />
                  <span className="hidden sm:inline">Déconnexion</span>
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 font-semibold transition ${isBrandedPage ? 'border-white/20 bg-white/5 text-white hover:bg-white/10' : 'border-line bg-white text-ink hover:bg-canvas'}`}
                >
                  <LogIn className={`h-4 w-4 ${isBrandedPage ? 'text-indigo-200' : 'text-brand-500'}`} />
                  <span>Se connecter</span>
                </Link>
                <Link
                  to="/register"
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-semibold text-white shadow-sm transition ${isBrandedPage ? 'bg-coral-500 hover:bg-coral-600' : 'bg-brand-500 hover:bg-brand-600'}`}
                >
                  <UserPlus className="h-4 w-4" />
                  <span className="hidden sm:inline">Créer un compte</span>
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className={isBrandedPage ? 'relative isolate min-h-[calc(100vh-4rem)] overflow-hidden bg-indigo-600' : 'mx-auto max-w-5xl px-4 py-8 sm:px-6'}>
        {isBrandedPage && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
            <div className="absolute inset-0 catalog-page-grid" />
          </div>
        )}
        <div className={isBrandedPage ? 'relative z-10 mx-auto max-w-5xl px-4 py-8 sm:px-6' : ''}>
          <Outlet />
        </div>
      </main>
    </div>
  );
}
