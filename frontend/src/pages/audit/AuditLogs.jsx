import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { auditApi } from '../../services/endpoints';
import { parseApiError } from '../../utils/errors';
import { formatDateTime } from '../../utils/format';
import Badge from '../../components/ui/Badge';
import Pagination from '../../components/ui/Pagination';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/States';
import { AUDIT_ACTION_LABELS, AUDIT_TARGET_LABELS } from '../../utils/auditLabels';

const METADATA_LABELS = {
  name: 'Nom',
  title: 'Événement',
  changed_fields: 'Éléments modifiés',
  status: 'Statut',
  visibility: 'Visibilité',
  capacity: 'Places',
  role: 'Rôle',
  target_user_id: 'Membre concerné',
  checker_user_id: 'Agent concerné',
  reason: 'Motif',
  event_id: 'Événement concerné',
  gate_id: 'Point d’accès',
  device_id: 'Scanner',
  registration_id: 'Inscription',
  ticket_id: 'Billet',
};

const FIELD_LABELS = {
  name: 'Nom',
  title: 'Titre',
  description: 'Description',
  branding_settings: 'Identité visuelle',
  cover_image: 'Image de couverture',
  start_at: 'Date de début',
  end_at: 'Date de fin',
  capacity: 'Capacité',
  status: 'Statut',
  visibility: 'Visibilité',
  role: 'Rôle',
  slug: 'Adresse de l’organisation',
  tagline: 'Slogan',
  primary_color: 'Couleur principale',
};

const STATUS_LABELS = {
  active: 'Actif',
  inactive: 'Inactif',
  draft: 'Brouillon',
  published: 'Publié',
  archived: 'Archivé',
  confirmed: 'Confirmée',
  cancelled: 'Annulée',
  valid: 'Valide',
  revoked: 'Révoqué',
  used: 'Utilisé',
};

const REASON_LABELS = {
  already_used: 'Billet déjà utilisé',
  revoked: 'Billet révoqué',
};

function formatMetadataValue(key, value) {
  if (key === 'changed_fields' && Array.isArray(value)) {
    return value.map((field) => FIELD_LABELS[field] || field).join(', ');
  }
  if (key === 'visibility' && typeof value === 'boolean') {
    return value ? 'Visible au public' : 'Masquée au public';
  }
  if (key === 'status') return STATUS_LABELS[value] || value;
  if (key === 'reason') return REASON_LABELS[value] || value;
  if (key === 'role') {
    return ({ owner: 'Propriétaire', admin: 'Administrateur', event_manager: 'Gestionnaire', checkin_staff: 'Agent de contrôle' })[value] || value;
  }
  if (['target_user_id', 'checker_user_id', 'event_id', 'gate_id', 'device_id', 'registration_id', 'ticket_id'].includes(key)) {
    return `#${value}`;
  }
  return Array.isArray(value) ? value.join(', ') : String(value);
}

function getVisibleMetadata(metadata = {}) {
  return Object.entries(metadata)
    .filter(([key, value]) => METADATA_LABELS[key] && value !== null && value !== '')
    .map(([key, value]) => ({ label: METADATA_LABELS[key], value: formatMetadataValue(key, value) }));
}

export default function AuditLogs() {
  const [logs, setLogs] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [targetTypeFilter, setTargetTypeFilter] = useState('');
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await auditApi.list({
        page,
        per_page: 20,
        action: actionFilter || undefined,
        target_type: targetTypeFilter || undefined,
      });
      setLogs(res.data || []);
      setMeta(res.meta || null);
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [page, actionFilter, targetTypeFilter]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-extrabold sm:text-3xl">Journal d’audit</h2>
        <p className="mt-1 text-muted">Traçabilité des actions administratives et de sécurité (réservée aux propriétaires et administrateurs).</p>
      </div>

      <div className="card grid gap-3 p-4 sm:grid-cols-2">
        <select
          className="field"
          value={actionFilter}
          onChange={(e) => { setActionFilter(e.target.value); setPage(1); }}
          aria-label="Filtrer par action"
        >
          <option value="">Toutes les actions</option>
          {Object.entries(AUDIT_ACTION_LABELS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        <select className="field" value={targetTypeFilter} onChange={(e) => { setTargetTypeFilter(e.target.value); setPage(1); }}>
          <option value="">Toutes les cibles</option>
          <option value="event">Événement</option>
          <option value="organization">Organisation</option>
          <option value="membership">Adhésion</option>
          <option value="registration_form">Formulaire</option>
          <option value="registration">Inscription</option>
          <option value="ticket">Billet</option>
          <option value="check_in">Check-in</option>
          <option value="gate">Porte</option>
          <option value="scanner_device">Scanner</option>
        </select>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="space-y-3 p-5">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : logs.length === 0 ? (
          <EmptyState icon={ShieldCheck} title="Aucune entrée d’audit" description="Les événements de sécurité apparaîtront ici." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-canvas/60 text-xs uppercase text-muted">
                  <tr>
                    <th className="px-5 py-3">Action</th>
                    <th className="px-5 py-3">Acteur</th>
                    <th className="px-5 py-3">Cible</th>
                    <th className="px-5 py-3">Métadonnées</th>
                    <th className="px-5 py-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {logs.map((log) => {
                    const visibleMetadata = getVisibleMetadata(log.metadata);

                    return (
                      <tr key={log.id} className="hover:bg-canvas/40">
                        <td className="px-5 py-3.5"><Badge tone="brand" dot={false}>{AUDIT_ACTION_LABELS[log.action] || log.action}</Badge></td>
                        <td className="px-5 py-3.5 font-medium">{log.actor?.name || (log.actor_id ? `User #${log.actor_id}` : 'Système')}</td>
                        <td className="px-5 py-3.5 text-muted">{AUDIT_TARGET_LABELS[log.target_type] || log.target_type} #{log.target_id ?? '—'}</td>
                        <td className="px-5 py-3.5 text-xs text-muted">
                          {visibleMetadata.length > 0 ? (
                            <dl className="space-y-1">
                              {visibleMetadata.map(({ label, value }) => (
                                <div key={label} className="flex flex-wrap gap-x-1.5">
                                  <dt className="font-semibold text-ink/70">{label}:</dt>
                                  <dd>{value}</dd>
                                </div>
                              ))}
                            </dl>
                          ) : '—'}
                        </td>
                        <td className="px-5 py-3.5 text-muted">{formatDateTime(log.created_at)}</td>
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
    </div>
  );
}
