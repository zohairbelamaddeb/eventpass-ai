import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, Clock3, ScanLine, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { eventApi } from '../../services/endpoints';
import { parseApiError } from '../../utils/errors';
import { formatDateTime } from '../../utils/format';
import Button from '../../components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/States';

export default function CheckerDashboard() {
  const { user, activeOrg } = useAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await eventApi.list({ per_page: 50 });
      setEvents(response.data || []);
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id]);

  useEffect(() => { load(); }, [load]);

  const upcomingEvents = events
    .filter((event) => event.status !== 'archived' && (!event.end_at || new Date(event.end_at) >= new Date()))
    .sort((a, b) => new Date(a.start_at || 0) - new Date(b.start_at || 0));

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl border border-brand-100 bg-gradient-to-br from-white via-brand-50/70 to-indigo-100/70 p-6 shadow-card sm:p-8">
        <div className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-brand-200/30 blur-3xl" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-brand-100 bg-white/80 px-3 py-1 text-xs font-semibold text-brand-700">
              <ShieldCheck className="h-3.5 w-3.5" /> Espace agent de contrôle
            </span>
            <h2 className="mt-4 font-display text-2xl font-extrabold text-ink sm:text-3xl">Bonjour, {user?.name}</h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
              Retrouvez vos événements assignés et lancez le contrôle des billets à l’entrée.
              {activeOrg?.name ? <> Organisation : <span className="font-semibold text-ink"> {activeOrg.name}</span>.</> : null}
            </p>
          </div>
          <Link to="/checkin" className="shrink-0">
            <Button icon={ScanLine}>Ouvrir le scanner</Button>
          </Link>
        </div>
      </section>

      <section className="card overflow-hidden">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold"><CalendarDays className="h-4 w-4 text-brand-500" /> Événements assignés</h3>
            <p className="mt-1 text-sm text-muted">Vous pouvez contrôler uniquement les événements attribués à votre compte.</p>
          </div>
          {!loading && !error && <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">{upcomingEvents.length} à venir</span>}
        </header>

        {loading ? (
          <div className="grid gap-4 p-5 md:grid-cols-2">{[1, 2].map((item) => <Skeleton key={item} className="h-36 w-full" />)}</div>
        ) : error ? (
          <div className="p-5"><ErrorState message={error} onRetry={load} /></div>
        ) : upcomingEvents.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={ScanLine}
              title="Aucun événement assigné pour le moment"
              description="Demandez à l’organisateur de vous ajouter à son équipe avec l’adresse e-mail de ce compte, puis de vous assigner à un événement. Seuls les événements qui vous sont attribués apparaîtront ici."
            />
          </div>
        ) : (
          <ul className="grid gap-4 p-5 md:grid-cols-2">
            {upcomingEvents.map((event) => (
              <li key={event.id} className="rounded-2xl border border-line bg-white p-4 transition hover:border-brand-200 hover:shadow-card">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-ink">{event.title}</p>
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-muted"><Clock3 className="h-3.5 w-3.5 shrink-0" />{formatDateTime(event.start_at)}</p>
                  </div>
                  <span className="shrink-0 rounded-xl bg-brand-50 p-2.5 text-brand-600"><CalendarDays className="h-5 w-5" /></span>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                  <span className="text-xs text-muted">{event.location || 'Lieu à confirmer'}</span>
                  <Link to={`/checkin?event=${event.id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-700">
                    Contrôler <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
