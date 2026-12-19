import { Link } from 'react-router-dom';
import { Building2, Mail, PlusCircle, ShieldCheck, UserRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatDate } from '../../utils/format';
import { RoleBadge } from '../../components/domain/StatusBadge';
import Button from '../../components/ui/Button';

export default function UserProfile() {
  const { user, organizations, canOrganize, switchWorkspace } = useAuth();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h2 className="font-display text-2xl font-extrabold sm:text-3xl">Mon profil</h2>
        <p className="mt-1 text-muted">Informations personnelles et accès associés à votre compte unique.</p>
      </div>

      <section className="card p-6 space-y-4">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
            <UserRound className="h-6 w-6" />
          </div>
          <div>
            <h3 className="font-display text-xl font-bold text-ink">{user?.name}</h3>
            <p className="inline-flex items-center gap-1.5 text-sm text-muted">
              <Mail className="h-4 w-4" /> {user?.email}
            </p>
          </div>
        </div>
        {user?.created_at && (
          <p className="border-t border-line pt-4 text-xs text-muted">
            Compte créé le {formatDate(user.created_at)}
          </p>
        )}
      </section>

      <section className="card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 font-display text-lg font-bold">
            <ShieldCheck className="h-5 w-5 text-brand-500" /> Organisations & rôles attribués
          </h3>
          {!canOrganize ? (
            <Link to="/onboarding/organization">
              <Button size="sm" icon={PlusCircle}>Devenir organisateur</Button>
            </Link>
          ) : (
            <Link to="/dashboard" onClick={() => switchWorkspace('organizer')}>
              <Button size="sm" variant="secondary" icon={Building2}>Ouvrir l’espace Organisateur</Button>
            </Link>
          )}
        </div>

        {organizations.length === 0 ? (
          <p className="text-sm text-muted">
            Vous utilisez actuellement EventPass AI en tant que participant. Vous pouvez créer une organisation à tout moment si vous souhaitez organiser vos propres événements.
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {organizations.map((org) => (
              <li key={org.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="font-semibold text-ink">{org.name}</p>
                  <p className="font-mono text-xs text-muted">{org.slug}</p>
                </div>
                {org.role && <RoleBadge role={org.role} />}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
