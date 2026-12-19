import { NavLink } from 'react-router-dom';
import { X } from 'lucide-react';
import Logo from '../components/domain/Logo';
import { NAV_GROUPS } from './navigation';
import { useAuth } from '../context/AuthContext';
import { can, WORKSPACE_LABELS } from '../utils/permissions';

export default function Sidebar({ onNavigate, onClose }) {
  const { activeRole, activeOrg, appMode, canOrganize, landingRoute } = useAuth();

  const visibleGroups = NAV_GROUPS
    .filter((group) => group.workspace === appMode)
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (item.hideIfOrganizer && canOrganize) return false;
        return !item.permission || can(activeRole, item.permission);
      }),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <div className="flex h-full flex-col bg-ink text-white">
      <div className="flex h-16 shrink-0 items-center justify-between px-5">
        <NavLink to={landingRoute} onClick={onNavigate}>
          <Logo light />
        </NavLink>
        {onClose && (
          <button onClick={onClose} aria-label="Fermer le menu" className="rounded-lg p-2 text-white/70 hover:bg-white/10">
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-3 overflow-y-auto px-3 py-4">
        {visibleGroups.map((group) => (
          <div key={group.id}>
            {!['organizer-org', 'organizer-analytics'].includes(group.id) && (
              <p className="px-3 pb-2 text-xs font-medium text-white/45">{group.label}</p>
            )}
            <ul className="space-y-0.5" aria-label={group.label}>
              {group.items.map(({ to, label, icon: Icon, end, accent }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={end}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                        isActive ? 'bg-white/10 text-white' : 'text-white/65 hover:bg-white/5 hover:text-white'
                      }`}
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && <span className="absolute -left-3 top-2 h-6 w-1 rounded-r-full bg-coral-500" />}
                        <Icon className={`h-[18px] w-[18px] ${accent ? 'text-coral-500' : isActive ? 'text-white' : 'text-white/55 group-hover:text-white'}`} />
                        {label}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="m-3 rounded-2xl bg-white/[0.06] p-4 ring-1 ring-white/10">
        <p className="truncate text-sm font-semibold">
          {appMode === 'participant'
            ? `Espace ${WORKSPACE_LABELS.participant}`
            : activeOrg
              ? activeOrg.name
              : `Espace ${WORKSPACE_LABELS[appMode]}`}
        </p>
        <p className="mt-1 text-[13px] leading-relaxed text-white/60">
          {appMode === 'participant'
            ? 'Retrouvez vos inscriptions, billets QR et prochains événements.'
            : 'Chaque autorisation et chaque billet sont vérifiés par le serveur.'}
        </p>
      </div>
    </div>
  );
}
