import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Menu,
  Building2,
  ChevronsUpDown,
  UserRound,
  Ellipsis,
  Check,
  LogOut,
  PlusCircle,
  Compass,
  ScanLine,
  Ticket,
} from 'lucide-react';
import Sidebar from './Sidebar';
import { ALL_ITEMS, MOBILE_TABS_BY_MODE, NAV_GROUPS } from './navigation';
import { useAuth, getWorkspaceLandingRoute } from '../context/AuthContext';
import { can, translateRole, WORKSPACE_LABELS } from '../utils/permissions';
import { RoleBadge } from '../components/domain/StatusBadge';

export default function AppLayout() {
  const [open, setOpen] = useState(false);
  const [orgMenuOpen, setOrgMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const orgMenuRef = useRef(null);
  const userMenuRef = useRef(null);

  const { pathname } = useLocation();
  const navigate = useNavigate();
  const {
    user,
    organizerOrgs,
    checkerOrgs,
    canOrganize,
    canCheckin,
    activeOrg,
    activeRole,
    selectOrganization,
    logout,
    appMode,
    switchWorkspace,
  } = useAuth();

  const modeItems = NAV_GROUPS.filter((g) => g.workspace === appMode).flatMap((g) => g.items);
  const current = [...modeItems, ...ALL_ITEMS]
    .sort((a, b) => b.to.length - a.to.length)
    .find((i) => (i.to === '/' ? pathname === '/' : pathname.startsWith(i.to)));

  const scopedOrgs = appMode === 'organizer'
    ? organizerOrgs
    : appMode === 'checker'
      ? checkerOrgs
      : [];

  const mobileTabPaths = MOBILE_TABS_BY_MODE[appMode] || MOBILE_TABS_BY_MODE.participant;
  const visibleTabs = mobileTabPaths
    .map((to) => ALL_ITEMS.find((i) => i.to === to))
    .filter((item) => item && (!item.permission || can(activeRole, item.permission)));

  const handleWorkspaceSwitch = (targetMode) => {
    const resolvedMode = switchWorkspace(targetMode);
    setUserMenuOpen(false);
    setOrgMenuOpen(false);
    navigate(getWorkspaceLandingRoute(resolvedMode));
  };

  const handleSelectOrg = (orgId) => {
    const nextMode = selectOrganization(orgId);
    setOrgMenuOpen(false);
    if (nextMode) {
      navigate(getWorkspaceLandingRoute(nextMode));
    }
  };

  useEffect(() => {
    setOpen(false);
    setOrgMenuOpen(false);
    setUserMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onDocClick = (e) => {
      if (orgMenuRef.current && !orgMenuRef.current.contains(e.target)) setOrgMenuOpen(false);
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) setUserMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const showParticipantWorkspace = appMode === 'checker';
  const showOrganizerWorkspace = canOrganize && appMode !== 'organizer';
  const showCheckerWorkspace = canCheckin && appMode !== 'checker';
  const hasWorkspaceOptions = showParticipantWorkspace || showOrganizerWorkspace || showCheckerWorkspace;

  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block"><Sidebar /></aside>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-ink/50 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <div className="relative h-full w-72 max-w-[85%] animate-sheet-in">
            <Sidebar onNavigate={() => setOpen(false)} onClose={() => setOpen(false)} />
          </div>
        </div>
      )}

      <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-white/10 bg-indigo-700 px-4 text-white shadow-[0_4px_18px_rgba(49,46,129,0.16)] sm:px-6">
        <button onClick={() => setOpen(true)} aria-label="Ouvrir le menu" className="rounded-xl p-2 text-white/85 hover:bg-white/10 lg:hidden">
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <h1 className="truncate text-lg font-bold text-white">{current?.label || 'EventPass AI'}</h1>
        </div>

        {/* Sélecteur d'espace rapide pour multi-espaces */}
        {hasWorkspaceOptions && (
          <div className="hidden items-center gap-1 rounded-xl border border-white/15 bg-white/10 p-1 md:flex" role="group" aria-label="Changer d’espace">
            {showParticipantWorkspace && (
              <button
                type="button"
                onClick={() => handleWorkspaceSwitch('participant')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  appMode === 'participant' ? 'bg-white text-brand-700 shadow-sm' : 'text-white/75 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Ticket className="h-3.5 w-3.5" /> Participant
              </button>
            )}
            {showOrganizerWorkspace && (
              <button
                type="button"
                onClick={() => handleWorkspaceSwitch('organizer')}
                aria-label="Espace Organisateur"
                title="Espace Organisateur"
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  appMode === 'organizer' ? 'bg-white text-brand-700 shadow-sm' : 'text-white/75 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Building2 className="h-3.5 w-3.5" />
              </button>
            )}
            {showCheckerWorkspace && (
              <button
                type="button"
                onClick={() => handleWorkspaceSwitch('checker')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  appMode === 'checker' ? 'bg-coral-500 text-white shadow-sm' : 'text-white/75 hover:bg-white/10 hover:text-white'
                }`}
              >
                <ScanLine className="h-3.5 w-3.5" /> Contrôle
              </button>
            )}
          </div>
        )}

        {/* Sélecteur d'organisation actif - Visible uniquement en espace Organisateur ou Checker */}
        {(appMode === 'organizer' || appMode === 'checker') && scopedOrgs.length > 0 && (
          <div className="relative" ref={orgMenuRef}>
            <button
              type="button"
              onClick={() => { setOrgMenuOpen((v) => !v); setUserMenuOpen(false); }}
              className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-white/15"
              aria-expanded={orgMenuOpen}
            >
              <Building2 className="h-4 w-4 shrink-0 text-indigo-200" />
              <span className="hidden max-w-[11rem] truncate sm:inline">{activeOrg?.name || 'Organisation'}</span>
              <ChevronsUpDown className="h-3.5 w-3.5 text-white/65" />
            </button>

            {orgMenuOpen && (
              <div className="absolute right-0 mt-2 w-72 overflow-hidden rounded-2xl border border-line bg-white shadow-pop">
                <div className="border-b border-line px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted">
                  {appMode === 'checker' ? 'Organisations assignées' : 'Vos organisations'}
                </div>
                <div className="max-h-64 divide-y divide-line/60 overflow-y-auto">
                  {scopedOrgs.map((org) => {
                    const isCurrent = String(org.id) === String(activeOrg?.id);
                    return (
                      <button
                        key={org.id}
                        type="button"
                        onClick={() => handleSelectOrg(org.id)}
                        className={`flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-sm transition hover:bg-canvas ${isCurrent ? 'bg-brand-50/50' : ''}`}
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ink">{org.name}</p>
                          {org.role && <div className="mt-0.5"><RoleBadge role={org.role} /></div>}
                        </div>
                        {isCurrent && <Check className="h-4 w-4 shrink-0 text-brand-600" />}
                      </button>
                    );
                  })}
                </div>
                {appMode === 'organizer' && (
                  <Link
                    to="/onboarding/organization"
                    onClick={() => setOrgMenuOpen(false)}
                    className="flex items-center gap-2 border-t border-line bg-canvas/60 px-4 py-2.5 text-sm font-semibold text-brand-600 hover:bg-brand-50"
                  >
                    <PlusCircle className="h-4 w-4" /> Créer une nouvelle organisation
                  </Link>
                )}
              </div>
            )}
          </div>
        )}

        {/* Menu utilisateur */}
        <div className="relative" ref={userMenuRef}>
          <button
            type="button"
            onClick={() => { setUserMenuOpen((v) => !v); setOrgMenuOpen(false); }}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-600 ring-1 ring-brand-100 hover:bg-brand-100"
            aria-label="Menu utilisateur"
          >
            <UserRound className="h-5 w-5" />
          </button>

          {userMenuOpen && (
            <div className="absolute right-0 mt-2 w-64 overflow-hidden rounded-2xl border border-line bg-white shadow-pop">
              <div className="border-b border-line px-4 py-3">
                <p className="truncate text-sm font-bold text-ink">{user?.name}</p>
                <p className="truncate text-xs text-muted">{user?.email}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-canvas px-2 py-0.5 text-[11px] font-semibold text-ink">
                    {WORKSPACE_LABELS[appMode]}
                  </span>
                  {appMode !== 'participant' && activeRole && translateRole(activeRole) === appMode && (
                    <RoleBadge role={activeRole} />
                  )}
                </div>
              </div>

              <div className="p-1.5">
                <Link
                  to="/explore"
                  onClick={() => setUserMenuOpen(false)}
                  className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-ink hover:bg-canvas"
                >
                  <Compass className="h-4 w-4 text-muted" /> Catalogue public
                </Link>

                {appMode === 'checker' && (
                  <button
                    type="button"
                    onClick={() => handleWorkspaceSwitch('participant')}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium text-brand-600 hover:bg-brand-50"
                  >
                    <Ticket className="h-4 w-4" /> Espace Participant
                  </button>
                )}

                {canOrganize && appMode !== 'organizer' && (
                  <button
                    type="button"
                    onClick={() => handleWorkspaceSwitch('organizer')}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium text-brand-600 hover:bg-brand-50"
                  >
                    <Building2 className="h-4 w-4" /> Espace Organisateur
                  </button>
                )}

                {canCheckin && appMode !== 'checker' && (
                  <button
                    type="button"
                    onClick={() => handleWorkspaceSwitch('checker')}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium text-coral-600 hover:bg-coral-50"
                  >
                    <ScanLine className="h-4 w-4" /> Espace Contrôle (Check-in)
                  </button>
                )}

                <button
                  type="button"
                  onClick={logout}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium text-rose-600 hover:bg-rose-50"
                >
                  <LogOut className="h-4 w-4" /> Se déconnecter
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 py-6 pb-28 sm:px-6 lg:pb-10">
        <Outlet key={`${appMode}-${activeOrg?.id || 'no-org'}`} />
      </main>

      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 backdrop-blur lg:hidden">
        <ul className="grid" style={{ gridTemplateColumns: `repeat(${visibleTabs.length + 1}, minmax(0, 1fr))` }}>
          {visibleTabs.map(({ to, label, icon: Icon, end, accent }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                className={({ isActive }) => `flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${isActive ? 'text-brand-600' : 'text-muted'}`}
              >
                <Icon className={`h-5 w-5 ${accent ? 'text-coral-500' : ''}`} />
                {label.split(' ')[0] === 'Tableau' ? 'Accueil' : label.split(' ')[0]}
              </NavLink>
            </li>
          ))}
          <li>
            <button onClick={() => setOpen(true)} className="flex w-full flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted">
              <Ellipsis className="h-5 w-5" />Plus
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}
