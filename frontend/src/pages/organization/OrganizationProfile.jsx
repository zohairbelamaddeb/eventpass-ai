import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Plus, Save, Trash2, CheckCircle2 } from 'lucide-react';
import { getWorkspaceLandingRoute, useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { orgApi } from '../../services/endpoints';
import { can } from '../../utils/permissions';
import { parseApiError } from '../../utils/errors';
import { formatDate } from '../../utils/format';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import Badge from '../../components/ui/Badge';
import { RoleBadge } from '../../components/domain/StatusBadge';
import { EmptyState } from '../../components/ui/States';

const slugify = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export default function OrganizationProfile() {
  const navigate = useNavigate();
  const { activeOrg, activeRole, organizerOrgs, selectOrganization, refreshProfile } = useAuth();
  const toast = useToast();

  const canUpdate = can(activeRole, 'org.update');
  const canDelete = can(activeRole, 'org.delete');

  const [name, setName] = useState(activeOrg?.name || '');
  const [slug, setSlug] = useState(activeOrg?.slug || '');
  const [tagline, setTagline] = useState(activeOrg?.branding_settings?.tagline || '');
  const [primaryColor, setPrimaryColor] = useState(activeOrg?.branding_settings?.primary_color || '#4F46E5');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newSlugTouched, setNewSlugTouched] = useState(false);
  const [newErrors, setNewErrors] = useState({});
  const [newFormError, setNewFormError] = useState('');
  const [creating, setCreating] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setName(activeOrg?.name || '');
    setSlug(activeOrg?.slug || '');
    setTagline(activeOrg?.branding_settings?.tagline || '');
    setPrimaryColor(activeOrg?.branding_settings?.primary_color || '#4F46E5');
    setErrors({});
  }, [activeOrg]);

  const onSave = async (e) => {
    e.preventDefault();
    if (!activeOrg) return;
    setErrors({});
    setFormError('');
    setSaving(true);
    try {
      await orgApi.update(activeOrg.id, {
        name: name.trim(),
        slug: slug.trim(),
        branding_settings: {
          ...(activeOrg.branding_settings || {}),
          tagline: tagline.trim() || null,
          primary_color: primaryColor || '#4F46E5',
        },
      });
      await refreshProfile();
      toast.success('Organisation mise à jour.');
    } catch (err) {
      const parsed = parseApiError(err);
      setErrors(parsed.fieldErrors);
      if (!Object.keys(parsed.fieldErrors).length) setFormError(parsed.message);
      toast.error(parsed.message);
    } finally {
      setSaving(false);
    }
  };

  const onCreate = async (e) => {
    e.preventDefault();
    setNewErrors({});
    setNewFormError('');
    setCreating(true);
    try {
      const created = await orgApi.create({ name: newName.trim(), slug: newSlug.trim() });
      await refreshProfile('organizer', created.id);
      setCreateOpen(false);
      setNewName('');
      setNewSlug('');
      setNewSlugTouched(false);
      toast.success(`Organisation « ${created.name} » créée et activée.`);
    } catch (err) {
      const parsed = parseApiError(err);
      setNewErrors(parsed.fieldErrors);
      if (!Object.keys(parsed.fieldErrors).length) setNewFormError(parsed.message);
      toast.error(parsed.message);
    } finally {
      setCreating(false);
    }
  };

  const onDelete = async () => {
    if (!activeOrg) return;
    setDeleting(true);
    try {
      await orgApi.remove(activeOrg.id);
      setDeleteOpen(false);
      const profile = await refreshProfile();
      toast.success('Organisation supprimée.');
      if (profile && profile.mode !== 'organizer') {
        navigate(getWorkspaceLandingRoute(profile.mode), { replace: true });
      }
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-extrabold sm:text-3xl">Profil de l’organisation</h2>
          <p className="mt-1 text-muted">Gérez votre espace actif, basculez d’organisation ou créez-en une nouvelle.</p>
        </div>
        <Button variant="accent" icon={Plus} onClick={() => setCreateOpen(true)}>Nouvelle organisation</Button>
      </div>

      {!activeOrg ? (
        <div className="card">
          <EmptyState
            icon={Building2}
            title="Aucune organisation sélectionnée"
            description="Créez votre première organisation pour commencer à publier des événements."
            action={<Button icon={Plus} onClick={() => setCreateOpen(true)}>Créer une organisation</Button>}
          />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <form onSubmit={onSave} className="card space-y-5 p-6 lg:col-span-2" noValidate>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
              <div>
                <h3 className="font-display text-lg font-bold">{activeOrg.name}</h3>
                <p className="text-xs text-muted">Créée le {formatDate(activeOrg.created_at)} · ID #{activeOrg.id}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={activeOrg.status === 'active' ? 'success' : 'warning'}>{activeOrg.status}</Badge>
                {activeRole && <RoleBadge role={activeRole} />}
              </div>
            </div>

            {formError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">
                {formError}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Nom de l’organisation"
                value={name}
                onChange={(e) => setName(e.target.value)}
                error={errors.name}
                disabled={!canUpdate}
                required
              />
              <Input
                label="Identifiant (slug)"
                value={slug}
                onChange={(e) => setSlug(slugify(e.target.value))}
                error={errors.slug}
                disabled={!canUpdate}
                required
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Slogan / Description courte"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                disabled={!canUpdate}
                placeholder="Ex : Conférences & Ateliers"
              />
              <div>
                <label className="mb-1.5 block text-sm font-medium text-ink">Couleur principale (branding)</label>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    disabled={!canUpdate}
                    className="h-10 w-14 cursor-pointer rounded-xl border border-line bg-white p-1"
                  />
                  <span className="font-mono text-sm text-muted">{primaryColor}</span>
                </div>
              </div>
            </div>

            {canUpdate && (
              <div className="flex justify-end border-t border-line pt-4">
                <Button type="submit" icon={Save} loading={saving}>Enregistrer les modifications</Button>
              </div>
            )}
          </form>

          <div className="space-y-6">
            <section className="card p-5">
              <h3 className="font-display text-base font-bold">Vos espaces ({organizerOrgs.length})</h3>
              <ul className="mt-3 space-y-2">
                {organizerOrgs.map((org) => {
                  const isCurrent = String(org.id) === String(activeOrg.id);
                  return (
                    <li key={org.id}>
                      <button
                        type="button"
                        onClick={() => {
                          selectOrganization(org.id);
                          toast.info(`Organisation « ${org.name} » sélectionnée.`);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl border p-3 text-left transition ${
                          isCurrent ? 'border-brand-500 bg-brand-50/50' : 'border-line hover:bg-canvas'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{org.name}</p>
                          <p className="truncate font-mono text-xs text-muted">{org.slug}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          {org.role && <RoleBadge role={org.role} />}
                          {isCurrent && <CheckCircle2 className="h-4 w-4 text-brand-600" />}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>

            {canDelete && (
              <section className="card border-rose-200 bg-rose-50/40 p-5">
                <h3 className="font-display text-base font-bold text-rose-800">Zone sensible</h3>
                <p className="mt-1 text-xs text-rose-700">La suppression d’une organisation efface définitivement ses événements et inscriptions.</p>
                <Button variant="danger" size="sm" icon={Trash2} className="mt-4" onClick={() => setDeleteOpen(true)}>
                  Supprimer cette organisation
                </Button>
              </section>
            )}
          </div>
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Nouvelle organisation" subtitle="Vous serez automatiquement assigné comme propriétaire.">
        <form onSubmit={onCreate} className="space-y-4" noValidate>
          {newFormError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">
              {newFormError}
            </div>
          )}
          <Input
            label="Nom de l’organisation"
            value={newName}
            onChange={(e) => { setNewName(e.target.value); if (!newSlugTouched) setNewSlug(slugify(e.target.value)); }}
            error={newErrors.name}
            placeholder="Ex : Tech Rabat"
            required
          />
          <Input
            label="Identifiant (slug)"
            value={newSlug}
            onChange={(e) => { setNewSlug(slugify(e.target.value)); setNewSlugTouched(true); }}
            error={newErrors.slug}
            hint="Lettres minuscules, chiffres et tirets uniquement."
            required
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>Annuler</Button>
            <Button type="submit" loading={creating}>Créer</Button>
          </div>
        </form>
      </Modal>

      <Modal open={deleteOpen} onClose={() => setDeleteOpen(false)} title="Confirmer la suppression" size="sm">
        <p className="text-sm text-muted">
          Voulez-vous vraiment supprimer <strong className="text-ink">{activeOrg?.name}</strong> ? Cette action est irréversible.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleteOpen(false)}>Annuler</Button>
          <Button variant="danger" loading={deleting} onClick={onDelete}>Supprimer définitivement</Button>
        </div>
      </Modal>
    </div>
  );
}
