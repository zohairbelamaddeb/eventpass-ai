import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, ExternalLink } from 'lucide-react';
import { meApi } from '../../services/endpoints';
import { parseApiError } from '../../utils/errors';
import { formatDateTime } from '../../utils/format';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/States';
import Pagination from '../../components/ui/Pagination';
import Button from '../../components/ui/Button';
import { RegistrationStatusBadge } from '../../components/domain/StatusBadge';

export default function MyRegistrations() {
  const [registrations, setRegistrations] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await meApi.registrations({ page, per_page: 10 });
      setRegistrations(res.data || []);
      setMeta(res.meta || null);
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => { load(); }, [load]);

  if (loading) return <div className="card p-6 space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-16 w-full" />)}</div>;
  if (error) return <div className="card"><ErrorState message={error} onRetry={load} /></div>;
  if (registrations.length === 0) {
    return (
      <div className="card">
        <EmptyState
          icon={CalendarDays}
          title="Aucune inscription"
          description="Vous n’êtes inscrit à aucun événement pour le moment."
          action={<Link to="/explore"><Button size="sm">Découvrir les événements</Button></Link>}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-2xl font-extrabold sm:text-3xl">Mes inscriptions</h2>
        <p className="mt-1 text-muted">Suivez l’état de vos participations aux événements.</p>
      </div>

      <div className="card overflow-hidden">
        <div className="divide-y divide-line">
          {registrations.map((reg) => (
            <div key={reg.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div className="min-w-0 space-y-1">
                <p className="font-semibold text-ink">{reg.event?.title || `Événement #${reg.event_id}`}</p>
                <p className="text-xs text-muted">
                  Inscrit le {formatDateTime(reg.created_at)}
                  {reg.event?.start_at ? ` · Début : ${formatDateTime(reg.event.start_at)}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <RegistrationStatusBadge value={reg.status} />
                {reg.event?.status === 'published' && (
                  <Link to={`/e/${reg.event_id}`}>
                    <Button variant="secondary" size="sm" icon={ExternalLink}>Détails</Button>
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
        <Pagination meta={meta} onPageChange={setPage} />
      </div>
    </div>
  );
}
