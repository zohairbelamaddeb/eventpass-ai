import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, ExternalLink, Plus, ScanLine, Search, Ticket, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { eventApi } from '../../services/endpoints';
import { can } from '../../utils/permissions';
import { parseApiError } from '../../utils/errors';
import { formatDateTime, formatNumber } from '../../utils/format';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Badge from '../../components/ui/Badge';
import Pagination from '../../components/ui/Pagination';
import { EventStatusBadge } from '../../components/domain/StatusBadge';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/States';
import EventFormModal from './EventFormModal';

export default function EventsList() {
  const { activeRole } = useAuth();
  const canWrite = can(activeRole, 'events.write');
  const canScan = can(activeRole, 'checkin.scan');

  const [events, setEvents] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [statusFilter, setStatusFilter] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState('');
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await eventApi.list({
        page,
        per_page: 10,
        search: debouncedSearch.trim() || undefined,
        status: statusFilter || undefined,
        visibility: visibilityFilter !== '' ? visibilityFilter : undefined,
      });
      setEvents(res.data || []);
      setMeta(res.meta || null);
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, statusFilter, visibilityFilter]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-extrabold sm:text-3xl">Événements</h2>
          <p className="mt-1 text-muted">Pilotez vos événements, leurs formulaires d’inscription et leurs accès.</p>
        </div>
        {canWrite && <Button variant="accent" icon={Plus} onClick={() => setModalOpen(true)}>Nouvel événement</Button>}
      </div>

      <div className="card p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Input
            icon={Search}
            placeholder="Rechercher par titre ou slug..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
          <select className="field" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} aria-label="Statut">
            <option value="">Tous les statuts</option>
            <option value="published">Publié</option>
            <option value="draft">Brouillon</option>
            <option value="archived">Archivé</option>
          </select>
          <select className="field" value={visibilityFilter} onChange={(e) => { setVisibilityFilter(e.target.value); setPage(1); }} aria-label="Visibilité">
            <option value="">Toute visibilité</option>
            <option value="true">Visible publiquement</option>
            <option value="false">Masqué</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-44 w-full rounded-2xl" />)}
        </div>
      ) : error ? (
        <div className="card"><ErrorState message={error} onRetry={load} /></div>
      ) : events.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={CalendarDays}
            title="Aucun événement"
            description="Créez votre premier événement pour configurer les inscriptions et les billets QR."
            action={canWrite && <Button icon={Plus} onClick={() => setModalOpen(true)}>Créer un événement</Button>}
          />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="divide-y divide-line">
            {events.map((ev) => {
              const isOpen = ev.status === 'published' && ev.visibility;
              return (
                <div key={ev.id} className="flex flex-col justify-between gap-4 p-5 transition hover:bg-canvas/40 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 items-start gap-4">
                    {ev.cover_image_url && (
                      <img src={ev.cover_image_url} alt="" className="h-20 w-28 shrink-0 rounded-xl object-cover" />
                    )}
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link to={`/events/${ev.id}`} className="font-display text-lg font-bold text-ink hover:text-brand-600">
                          {ev.title}
                        </Link>
                        <EventStatusBadge value={ev.status} />
                        <Badge tone={ev.visibility ? 'brand' : 'neutral'} dot={false}>
                          {ev.visibility ? 'Public' : 'Masqué'}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted">
                        {formatDateTime(ev.start_at)} → {formatDateTime(ev.end_at)}
                      </p>
                      <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
                        <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" /> {formatNumber(ev.registrations_count ?? 0)} inscrit(s)</span>
                        <span className="inline-flex items-center gap-1"><Ticket className="h-3.5 w-3.5" /> Capacité : {ev.capacity != null ? formatNumber(ev.capacity) : 'Illimitée'}</span>
                        <span className="inline-flex items-center gap-1"><ScanLine className="h-3.5 w-3.5" /> {formatNumber(ev.check_ins_count ?? 0)} scan(s)</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {isOpen && (
                      <Link to={`/e/${ev.id}`} target="_blank" rel="noreferrer">
                        <Button variant="secondary" size="sm" icon={ExternalLink}>Page publique</Button>
                      </Link>
                    )}
                    {canScan && (
                      <Link to={`/checkin?event=${ev.id}`}>
                        <Button variant="secondary" size="sm" icon={ScanLine}>Scanner</Button>
                      </Link>
                    )}
                    <Link to={`/events/${ev.id}`}>
                      <Button size="sm">Gérer</Button>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
          <Pagination meta={meta} onPageChange={setPage} />
        </div>
      )}

      <EventFormModal open={modalOpen} onClose={() => setModalOpen(false)} onSaved={() => { setPage(1); load(); }} />
    </div>
  );
}
