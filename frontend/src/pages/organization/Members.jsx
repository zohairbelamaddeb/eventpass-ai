import { useCallback, useEffect, useState } from 'react';
import { Info, Plus, Search, Trash2, UsersRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { membershipApi } from '../../services/endpoints';
import { can, ROLES } from '../../utils/permissions';
import { parseApiError } from '../../utils/errors';
import { formatDate } from '../../utils/format';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import Pagination from '../../components/ui/Pagination';
import { MemberStatusBadge, RoleBadge } from '../../components/domain/StatusBadge';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/States';

const ASSIGNABLE_ROLES = ['admin', 'event_manager', 'checkin_staff', 'participant'];

export default function Members() {
  const { activeRole, user } = useAuth();
  const toast = useToast();
  const canWrite = can(activeRole, 'members.write');

  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [addOpen, setAddOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('event_manager');
  const [status, setStatus] = useState('active');
  const [addErrors, setAddErrors] = useState({});
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await membershipApi.list({
        page,
        per_page: 15,
        search: debouncedSearch.trim() || undefined,
        role: roleFilter || undefined,
        status: statusFilter || undefined,
      });
      setItems(res.data || []);
      setMeta(res.meta || null);
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, roleFilter, statusFilter]);

  useEffect(() => { load(); }, [load]);

  const onAdd = async (e) => {
    e.preventDefault();
    setAddErrors({});
    setAdding(true);
    try {
      await membershipApi.create({ email: email.trim(), role, status: role === 'checkin_staff' ? 'active' : status });
      toast.success('Membre ajouté à l’organisation.');
      setAddOpen(false);
      setEmail('');
      setPage(1);
      load();
    } catch (err) {
      const parsed = parseApiError(err);
      setAddErrors(parsed.fieldErrors);
      toast.error(parsed.message);
    } finally {
      setAdding(false);
    }
  };

  const onUpdateField = async (membership, patch) => {
    try {
      const updated = await membershipApi.update(membership.id, patch);
      setItems((prev) => prev.map((m) => (m.id === membership.id ? updated : m)));
      toast.success('Adhésion mise à jour.');
    } catch (err) {
      toast.error(parseApiError(err).message);
    }
  };

  const onDelete = async (membership) => {
    if (!window.confirm(`Retirer ${membership.user?.name || 'ce membre'} de l'organisation ?`)) return;
    try {
      await membershipApi.remove(membership.id);
      toast.success('Membre retiré.');
      load();
    } catch (err) {
      toast.error(parseApiError(err).message);
    }
  };

  const availableRolesForEdit = activeRole === 'owner'
    ? ['owner', ...ASSIGNABLE_ROLES]
    : ASSIGNABLE_ROLES;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-extrabold sm:text-3xl">Membres & Rôles</h2>
          <p className="mt-1 text-muted">Attribuez les rôles de votre équipe (contrôlés côté serveur à chaque requête).</p>
        </div>
        {canWrite && <Button variant="accent" icon={Plus} onClick={() => setAddOpen(true)}>Ajouter un membre</Button>}
      </div>

      <div className="flex gap-3 rounded-2xl border border-brand-100 bg-brand-50/70 p-4 text-sm text-brand-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
        <p>
          <span className="font-semibold">Pour ajouter un agent de contrôle :</span> la personne crée d’abord un compte EventPass avec son e-mail, vous l’ajoutez ici avec le rôle « Agent de contrôle », puis vous l’assignez aux événements concernés. Elle se connecte ensuite avec le même compte pour accéder à son espace Check-in.
        </p>
      </div>

      <div className="card p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Input
            icon={Search}
            placeholder="Rechercher nom ou e-mail..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
          <select
            className="field"
            value={roleFilter}
            onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }}
            aria-label="Filtrer par rôle"
          >
            <option value="">Tous les rôles</option>
            {Object.entries(ROLES).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
          <select
            className="field"
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            aria-label="Filtrer par statut"
          >
            <option value="">Tous les statuts</option>
            <option value="active">Actif</option>
            <option value="invited">Invité</option>
            <option value="suspended">Suspendu</option>
          </select>
        </div>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="space-y-3 p-5">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : items.length === 0 ? (
          <EmptyState icon={UsersRound} title="Aucun membre trouvé" description="Modifiez vos filtres ou ajoutez un collaborateur existant." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-canvas/60 text-xs font-semibold uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-5 py-3">Membre</th>
                    <th className="px-5 py-3">Rôle</th>
                    <th className="px-5 py-3">Statut</th>
                    <th className="px-5 py-3">Ajouté le</th>
                    {canWrite && <th className="px-5 py-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {items.map((m) => {
                    const isSelf = m.user_id === user?.id;
                    const targetIsOwner = m.role === 'owner';
                    const canEditRow = canWrite && (activeRole === 'owner' || !targetIsOwner);

                    return (
                      <tr key={m.id} className="hover:bg-canvas/50">
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-ink">
                            {m.user?.name || `Utilisateur #${m.user_id}`}
                            {isSelf && <span className="ml-2 text-xs text-brand-600">(vous)</span>}
                          </p>
                          <p className="text-xs text-muted">{m.user?.email}</p>
                        </td>
                        <td className="px-5 py-3.5">
                          {canEditRow ? (
                            <select
                              className="field h-9 py-1 text-xs"
                              value={m.role}
                              onChange={(e) => onUpdateField(m, { role: e.target.value })}
                              aria-label={`Rôle de ${m.user?.name}`}
                            >
                              {availableRolesForEdit.map((r) => <option key={r} value={r}>{ROLES[r]}</option>)}
                            </select>
                          ) : (
                            <RoleBadge role={m.role} />
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          {canEditRow ? (
                            <select
                              className="field h-9 py-1 text-xs"
                              value={m.status}
                              onChange={(e) => onUpdateField(m, { status: e.target.value })}
                              aria-label={`Statut de ${m.user?.name}`}
                            >
                              <option value="active">Actif</option>
                              <option value="invited">Invité</option>
                              <option value="suspended">Suspendu</option>
                            </select>
                          ) : (
                            <MemberStatusBadge value={m.status} />
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-muted">{formatDate(m.created_at)}</td>
                        {canWrite && (
                          <td className="px-5 py-3.5 text-right">
                            {canEditRow && (
                              <Button variant="ghost" size="sm" icon={Trash2} className="text-rose-600 hover:bg-rose-50" onClick={() => onDelete(m)}>
                                Retirer
                              </Button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination meta={meta} onPageChange={setPage} />
          </>
        )}
      </div>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Ajouter un membre" subtitle="La personne doit déjà avoir un compte EventPass AI avec cette adresse e-mail.">
        <form onSubmit={onAdd} className="space-y-4">
          <Input
            label="E-mail de l’utilisateur"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={addErrors.email}
            placeholder="collaborateur@eventpass.test"
            required
          />
          <div>
            <label className="mb-1.5 block text-sm font-medium text-ink">Rôle attribué</label>
            <select className="field" value={role} onChange={(e) => { setRole(e.target.value); if (e.target.value === 'checkin_staff') setStatus('active'); }}>
              {ASSIGNABLE_ROLES.map((r) => <option key={r} value={r}>{ROLES[r]}</option>)}
            </select>
            {addErrors.role && <p className="mt-1 text-xs text-rose-600">{addErrors.role}</p>}
          </div>
          {role === 'checkin_staff' ? (
            <div className="rounded-xl border border-brand-100 bg-brand-50/70 px-3.5 py-3 text-xs leading-relaxed text-brand-900">
              L’accès sera activé immédiatement pour que vous puissiez l’assigner à un événement. La personne devra se connecter avec ce compte, puis elle ne verra que les événements que vous lui attribuez.
            </div>
          ) : <div>
            <label className="mb-1.5 block text-sm font-medium text-ink">Statut initial</label>
            <select className="field" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="active">Actif</option>
              <option value="invited">Invité</option>
            </select>
          </div>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setAddOpen(false)}>Annuler</Button>
            <Button type="submit" loading={adding}>Ajouter</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
